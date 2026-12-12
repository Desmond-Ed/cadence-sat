"""Bounded OR-Tools CP-SAT execution engine and infeasibility core extractor."""

import gc
import time
from typing import Any

from ortools.sat.python import cp_model

from cadence_sat.schemas.ir import Assignment, ConflictItem, SolveRequest, SolveResponse
from cadence_sat.solver.compiler import AssumptionMeta, CompiledModel, compile_model
from cadence_sat.solver.verifier import compute_soft_penalty, verify_solution


def _status_to_str(status_code: Any) -> str:
    """Map OR-Tools CP-SAT status code to canonical API status literal."""
    if status_code == cp_model.OPTIMAL:
        return "OPTIMAL"
    if status_code == cp_model.FEASIBLE:
        return "FEASIBLE"
    if status_code == cp_model.INFEASIBLE:
        return "INFEASIBLE"
    if status_code == cp_model.MODEL_INVALID:
        return "MODEL_INVALID"
    return "UNKNOWN"


def _build_suggestions(metas: list[AssumptionMeta]) -> list[str]:
    """Produce actionable human-readable relaxation suggestions from a conflict core."""
    suggestions: list[str] = []
    seen: set[str] = set()
    for meta in metas:
        if meta.is_user_rule:
            msg = (
                f"Disable rule '{meta.rule_id}' ({meta.source_text}) "
                "or convert it to a soft preference."
            )
        elif meta.rule_id.startswith("BASE_COVERAGE:"):
            task_id = meta.rule_id.split(":", 1)[1]
            msg = (
                f"Add eligible resources or lower required_resources for task '{task_id}'."
            )
        elif meta.rule_id.startswith("BASE_SKILL:"):
            msg = f"Relax skill requirement or assign cross-trained resource ({meta.source_text})."
        elif meta.rule_id.startswith("BASE_AVAILABILITY:"):
            msg = f"Expand resource available_slots ({meta.source_text})."
        else:
            msg = f"Review structural capacity constraint: {meta.source_text}"

        if msg not in seen:
            seen.add(msg)
            suggestions.append(msg)
    return suggestions


def _extract_conflicts(
    solver: cp_model.CpSolver,
    compiled: CompiledModel,
) -> tuple[list[ConflictItem], list[str]]:
    """Map CP-SAT sufficient_assumptions_for_infeasibility() indices to ConflictItems."""
    raw_indices = list(solver.sufficient_assumptions_for_infeasibility())
    metas: list[AssumptionMeta] = []
    seen_ids: set[str] = set()
    for lit_idx in raw_indices:
        meta = compiled.assumption_map.get(lit_idx)
        if meta is not None and meta.rule_id not in seen_ids:
            seen_ids.add(meta.rule_id)
            metas.append(meta)

    # Order user rules before structural base constraints so operators see actionable rules first.
    metas.sort(key=lambda m: (0 if m.is_user_rule else 1, m.rule_id))
    conflicts = [
        ConflictItem(
            rule_id=meta.rule_id,
            source_text=meta.source_text,
            explanation=meta.explanation,
        )
        for meta in metas
    ]
    return conflicts, _build_suggestions(metas)


def _new_solver(time_limit_seconds: float, num_workers: int) -> cp_model.CpSolver:
    """Create a CpSolver configured with Render Free 512MB RAM guardrails."""
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_seconds
    solver.parameters.num_workers = num_workers
    return solver


def solve_schedule(
    request: SolveRequest,
    *,
    max_time_cap: float = 5.0,
    num_workers: int = 2,
) -> SolveResponse:
    """Solve a SolveRequest deterministically with OR-Tools CP-SAT and verify 0 violations."""
    start_ns = time.perf_counter_ns()
    bounded_time = min(float(request.time_limit_seconds), float(max_time_cap), 5.0)
    bounded_workers = min(max(int(num_workers), 1), 2)

    has_soft_rules = any(not rule.hard for rule in request.rules)

    compiled: CompiledModel | None = None
    solver: cp_model.CpSolver | None = None

    try:
        # Phase 1: Keep base constraints unconditional for fast LP propagation.
        # Gate hard user rules with assumptions when no soft objective is present.
        compiled = compile_model(
            request,
            include_user_assumptions=not has_soft_rules,
            include_base_assumptions=False,
            include_user_rules=True,
            include_objective=True,
        )
        solver = _new_solver(bounded_time, bounded_workers)
        status_code = solver.solve(compiled.model)

        if status_code in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            task_slot_map = {t.id: t.slot for t in request.tasks}
            assignments = [
                Assignment(
                    task_id=task_id,
                    resource_id=res_id,
                    slot=task_slot_map[task_id],
                )
                for (res_id, task_id), var in compiled.x_vars.items()
                if solver.value(var) == 1
            ]
            assignments.sort(key=lambda a: (a.slot, a.task_id, a.resource_id))

            violations = verify_solution(request, assignments)
            if violations:
                raise RuntimeError(
                    "Post-solve verifier detected hard-constraint violation(s): "
                    + "; ".join(violations)
                )

            penalty = compute_soft_penalty(request, assignments)
            elapsed_ms = max(1, (time.perf_counter_ns() - start_ns) // 1_000_000)
            status_str = _status_to_str(status_code)
            return SolveResponse(
                status=status_str,  # type: ignore[arg-type]
                solve_time_ms=elapsed_ms,
                verified_zero_violations=True,
                assignments=assignments,
                soft_penalty_score=penalty,
            )

        if status_code == cp_model.INFEASIBLE:
            conflicts: list[ConflictItem] = []
            suggestions: list[str] = []

            if not has_soft_rules:
                conflicts, suggestions = _extract_conflicts(solver, compiled)

            # Tier A: Satisfaction-only pass with user-rule assumptions (num_workers=1)
            if not conflicts and any(rule.hard for rule in request.rules):
                elapsed_sec = (time.perf_counter_ns() - start_ns) / 1_000_000_000.0
                diag_budget = max(0.5, min(bounded_time, 5.0 - elapsed_sec))
                tier_a_compiled = compile_model(
                    request,
                    include_user_assumptions=True,
                    include_base_assumptions=False,
                    include_user_rules=True,
                    include_objective=False,
                )
                tier_a_solver = _new_solver(diag_budget, 1)
                tier_a_status = tier_a_solver.solve(tier_a_compiled.model)
                if tier_a_status == cp_model.INFEASIBLE:
                    conflicts, suggestions = _extract_conflicts(tier_a_solver, tier_a_compiled)
                del tier_a_solver
                del tier_a_compiled

            # Tier B: Base structural diagnostic pass when base problem itself is infeasible
            if not conflicts:
                elapsed_sec = (time.perf_counter_ns() - start_ns) / 1_000_000_000.0
                diag_budget = max(0.5, min(bounded_time, 5.0 - elapsed_sec))
                tier_b_compiled = compile_model(
                    request,
                    include_user_assumptions=False,
                    include_base_assumptions=True,
                    include_user_rules=False,
                    include_objective=False,
                )
                tier_b_solver = _new_solver(diag_budget, 1)
                tier_b_status = tier_b_solver.solve(tier_b_compiled.model)
                if tier_b_status == cp_model.INFEASIBLE:
                    conflicts, suggestions = _extract_conflicts(tier_b_solver, tier_b_compiled)
                del tier_b_solver
                del tier_b_compiled

            elapsed_ms = max(1, (time.perf_counter_ns() - start_ns) // 1_000_000)
            return SolveResponse(
                status="INFEASIBLE",
                solve_time_ms=elapsed_ms,
                verified_zero_violations=False,
                conflicts=conflicts,
                suggested_relaxations=suggestions,
            )

        elapsed_ms = max(1, (time.perf_counter_ns() - start_ns) // 1_000_000)
        status_str = _status_to_str(status_code)
        return SolveResponse(
            status=status_str,  # type: ignore[arg-type]
            solve_time_ms=elapsed_ms,
            verified_zero_violations=False,
        )
    finally:
        del solver
        del compiled
        gc.collect()
