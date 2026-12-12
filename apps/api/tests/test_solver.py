"""Comprehensive unit tests for CP-SAT compiler, engine, assumption core, and verifier."""

from cadence_sat.fixtures.templates import build_clinic_icu_template, build_freight_weekly_template
from cadence_sat.schemas.ir import (
    Assignment,
    AssignPairRule,
    AvailabilityRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    SolveRequest,
    Task,
)
from cadence_sat.solver.engine import solve_schedule
from cadence_sat.solver.verifier import compute_soft_penalty, verify_solution


def test_freight_template_solves_optimal_with_zero_violations() -> None:
    tpl = build_freight_weekly_template()
    req = SolveRequest(
        scenario_name=tpl.id,
        domain=tpl.domain,
        resources=tpl.resources,
        tasks=tpl.tasks,
        rules=tpl.rules,
    )
    resp = solve_schedule(req)
    assert resp.status in ("OPTIMAL", "FEASIBLE")
    assert resp.verified_zero_violations is True
    assert len(resp.assignments) == len(tpl.tasks)
    assert verify_solution(req, resp.assignments) == []
    assert resp.soft_penalty_score == compute_soft_penalty(req, resp.assignments)


def test_clinic_template_solves_optimal_with_zero_violations() -> None:
    tpl = build_clinic_icu_template()
    req = SolveRequest(
        scenario_name=tpl.id,
        domain=tpl.domain,
        resources=tpl.resources,
        tasks=tpl.tasks,
        rules=tpl.rules,
    )
    resp = solve_schedule(req)
    assert resp.status in ("OPTIMAL", "FEASIBLE")
    assert resp.verified_zero_violations is True
    assert len(resp.assignments) == len(tpl.tasks)
    assert verify_solution(req, resp.assignments) == []


def test_no_back_to_back_boundary_semantics() -> None:
    resources = [Resource(id="r1", name="R1"), Resource(id="r2", name="R2")]
    tasks = [
        Task(id="t0", name="Slot 0", slot=0),
        Task(id="t1", name="Slot 1", slot=1),
        Task(id="t2", name="Slot 2", slot=2),
    ]
    # Gap=1 forbids r1 from taking slot 0 and 1, so r1 takes slot 0 and 2 or r2 takes slot 1.
    req = SolveRequest(
        scenario_name="gap-boundary",
        resources=resources,
        tasks=tasks,
        rules=[
            AssignPairRule(
                rule_id="req-r1-t0",
                kind="REQUIRE_ASSIGNMENT",
                resource_id="r1",
                task_id="t0",
            ),
            AssignPairRule(
                rule_id="req-r1-t2",
                kind="REQUIRE_ASSIGNMENT",
                resource_id="r1",
                task_id="t2",
            ),
            NoBackToBackRule(rule_id="gap-1", resource_id="r1", min_gap_slots=1),
        ],
    )
    resp = solve_schedule(req)
    assert resp.status == "OPTIMAL"
    assert resp.verified_zero_violations is True

    # Now require min_gap_slots=2: abs(2 - 0) == 2 <= 2, which must be INFEASIBLE!
    req_infeasible = SolveRequest(
        scenario_name="gap-boundary-infeasible",
        resources=resources,
        tasks=tasks,
        rules=[
            AssignPairRule(
                rule_id="req-r1-t0",
                kind="REQUIRE_ASSIGNMENT",
                resource_id="r1",
                task_id="t0",
            ),
            AssignPairRule(
                rule_id="req-r1-t2",
                kind="REQUIRE_ASSIGNMENT",
                resource_id="r1",
                task_id="t2",
            ),
            NoBackToBackRule(rule_id="gap-2", resource_id="r1", min_gap_slots=2),
        ],
    )
    resp_inf = solve_schedule(req_infeasible)
    assert resp_inf.status == "INFEASIBLE"
    conflict_ids = {c.rule_id for c in resp_inf.conflicts}
    assert conflict_ids == {"req-r1-t0", "req-r1-t2", "gap-2"}


def test_soft_preference_minimization() -> None:
    resources = [Resource(id="r1", name="R1"), Resource(id="r2", name="R2")]
    tasks = [Task(id="t0", name="T0", slot=0), Task(id="t1", name="T1", slot=1)]
    # Soft preference: prefer r1 max 0 tasks (weight 10); solver assigns both to r2 (penalty 0).
    req = SolveRequest(
        scenario_name="soft-opt",
        resources=resources,
        tasks=tasks,
        rules=[
            MaxTasksRule(
                rule_id="soft-r1-0",
                resource_id="r1",
                max_tasks=0,
                hard=False,
                weight=10,
            )
        ],
    )
    resp = solve_schedule(req)
    assert resp.status == "OPTIMAL"
    assert resp.soft_penalty_score == 0
    assert all(a.resource_id == "r2" for a in resp.assignments)


def test_infeasibility_core_with_soft_rules_present() -> None:
    tpl = build_freight_weekly_template()
    # Sam (d1) can only work Mon-Wed (rule-freight-sam-mon-wed), add conflicting requirement on Fri!
    rules = list(tpl.rules) + [
        AssignPairRule(
            rule_id="rule-sam-must-fri",
            kind="REQUIRE_ASSIGNMENT",
            resource_id="d1",
            task_id="r-fri-haz",
            hard=True,
            source_text="Driver Sam must take Fri Hazmat Priority",
        )
    ]
    req = SolveRequest(
        scenario_name="freight-conflict-with-soft",
        domain="freight",
        resources=tpl.resources,
        tasks=tpl.tasks,
        rules=rules,
    )
    resp = solve_schedule(req)
    assert resp.status == "INFEASIBLE"
    assert resp.verified_zero_violations is False
    assert len(resp.conflicts) >= 1
    conflict_ids = {c.rule_id for c in resp.conflicts}
    assert "rule-sam-must-fri" in conflict_ids
    assert resp.suggested_relaxations


def test_infeasibility_core_on_impossible_base_skill_or_coverage() -> None:
    req = SolveRequest(
        scenario_name="impossible-skill",
        resources=[Resource(id="r1", name="R1", skills=["CDL"])],
        tasks=[Task(id="t1", name="Hazmat Run", slot=0, required_skills=["Hazmat"])],
        rules=[],
    )
    resp = solve_schedule(req)
    assert resp.status == "INFEASIBLE"
    assert len(resp.conflicts) >= 1
    conflict_ids = {c.rule_id for c in resp.conflicts}
    assert any(cid.startswith("BASE_") for cid in conflict_ids)


def test_global_max_tasks_infeasibility_core_is_fast_with_soft_rules() -> None:
    tpl = build_clinic_icu_template()
    rules = list(tpl.rules) + [
        MaxTasksRule(
            rule_id="c14-max2",
            resource_id="*",
            max_tasks=2,
            hard=True,
            source_text="No clinician may work more than 2 shifts",
        )
    ]
    req = SolveRequest(
        scenario_name="clinic-global-max-2-conflict",
        domain="clinic",
        resources=tpl.resources,
        tasks=tpl.tasks,
        rules=rules,
    )
    resp = solve_schedule(req)
    assert resp.status == "INFEASIBLE"
    assert resp.solve_time_ms < 2500
    conflict_ids = {c.rule_id for c in resp.conflicts}
    assert "c14-max2" in conflict_ids


def test_independent_verifier_catches_all_constraint_violations() -> None:
    req = SolveRequest(
        scenario_name="verify-check",
        resources=[
            Resource(id="r1", name="R1", skills=["CDL"], available_slots=[0, 1]),
            Resource(id="r2", name="R2", skills=["CDL", "Hazmat"], available_slots=[0, 1, 2]),
        ],
        tasks=[
            Task(id="t0", name="T0", slot=0, required_skills=["Hazmat"]),
            Task(id="t1", name="T1", slot=1, required_skills=["CDL"]),
            Task(id="t2", name="T2", slot=2, required_skills=["CDL"]),
        ],
        rules=[
            AvailabilityRule(rule_id="avail-r1", resource_id="r1", allowed_slots=[1]),
            MaxTasksRule(rule_id="max-r2", resource_id="r2", max_tasks=1),
            NoBackToBackRule(rule_id="gap-r2", resource_id="r2", min_gap_slots=1),
        ],
    )
    bad_assignments = [
        Assignment(task_id="t0", resource_id="r1", slot=0),  # violates skill + avail-r1
        Assignment(task_id="t1", resource_id="r2", slot=1),
        Assignment(task_id="t2", resource_id="r2", slot=2),  # violates max-r2 + gap-r2
    ]
    violations = verify_solution(req, bad_assignments)
    assert len(violations) >= 4
    assert any("lacks required skills" in v for v in violations)
    assert any("avail-r1" in v for v in violations)
    assert any("max-r2" in v for v in violations)
    assert any("gap-r2" in v for v in violations)
