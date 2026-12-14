"""30-scenario Neuro-Symbolic vs. Greedy Baseline evaluation suite for CadenceSAT."""

from __future__ import annotations

import math
import statistics
import sys
from collections import defaultdict
from dataclasses import dataclass

from cadence_sat.fixtures.templates import build_clinic_icu_template, build_freight_weekly_template
from cadence_sat.schemas.ir import (
    Assignment,
    AssignPairRule,
    AvailabilityRule,
    ConstraintRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    SolveRequest,
    Task,
)
from cadence_sat.solver.engine import solve_schedule
from cadence_sat.solver.verifier import verify_solution


@dataclass(frozen=True)
class EvalScenario:
    """Single benchmark case with expected feasibility and conflict expectations."""

    scenario_id: str
    domain: str
    description: str
    request: SolveRequest
    expect_feasible: bool
    expected_conflict_ids: tuple[str, ...] = ()


def _naive_greedy_schedule(request: SolveRequest) -> list[Assignment]:
    """Simulate a naive single-pass greedy heuristic (lacks global constraint propagation)."""
    assignments: list[Assignment] = []
    res_slot_used: set[tuple[str, int]] = set()
    res_counts: dict[str, int] = defaultdict(int)

    for task in sorted(request.tasks, key=lambda t: t.slot):
        needed = task.required_resources
        assigned = 0
        # Pick eligible resources in order of fewest tasks so far, ignoring lookahead/user rules
        candidates = sorted(request.resources, key=lambda r: res_counts[r.id])
        for res in candidates:
            if (res.id, task.slot) in res_slot_used:
                continue
            if not set(task.required_skills).issubset(set(res.skills)):
                continue
            assignments.append(Assignment(task_id=task.id, resource_id=res.id, slot=task.slot))
            res_slot_used.add((res.id, task.slot))
            res_counts[res.id] += 1
            assigned += 1
            if assigned == needed:
                break
    return assignments


def _freight_req(
    name: str,
    extra_rules: list[ConstraintRule] | None = None,
    *,
    replace_rules: list[ConstraintRule] | None = None,
    extra_tasks: list[Task] | None = None,
) -> SolveRequest:
    tpl = build_freight_weekly_template()
    rules = list(replace_rules) if replace_rules is not None else list(tpl.rules)
    if extra_rules:
        rules.extend(extra_rules)
    tasks = list(tpl.tasks) + (extra_tasks or [])
    return SolveRequest(
        scenario_name=name,
        domain="freight",
        resources=tpl.resources,
        tasks=tasks,
        rules=rules,
    )


def _clinic_req(
    name: str,
    extra_rules: list[ConstraintRule] | None = None,
    *,
    replace_rules: list[ConstraintRule] | None = None,
) -> SolveRequest:
    tpl = build_clinic_icu_template()
    rules = list(replace_rules) if replace_rules is not None else list(tpl.rules)
    if extra_rules:
        rules.extend(extra_rules)
    return SolveRequest(
        scenario_name=name,
        domain="clinic",
        resources=tpl.resources,
        tasks=tpl.tasks,
        rules=rules,
    )


def build_eval_scenarios() -> list[EvalScenario]:
    """Construct 30 deterministic scenarios: 15 Freight (11+4) and 15 Clinic (11+4)."""
    scenarios: list[EvalScenario] = [
        # --- 11 Feasible Freight Scenarios ---
        EvalScenario("F01", "freight", "Baseline weekly freight dispatch", _freight_req("F01"), True),
        EvalScenario(
            "F02",
            "freight",
            "Sam required on Mon Port Hazmat",
            _freight_req(
                "F02",
                [AssignPairRule(rule_id="f02-req", kind="REQUIRE_ASSIGNMENT", resource_id="d1", task_id="r-mon-haz")],
            ),
            True,
        ),
        EvalScenario(
            "F03",
            "freight",
            "Ava soft preference max 2 routes",
            _freight_req(
                "F03",
                [MaxTasksRule(rule_id="f03-soft", resource_id="d4", max_tasks=2, hard=False, weight=25)],
            ),
            True,
        ),
        EvalScenario(
            "F04",
            "freight",
            "Omar Thu-Sun availability window",
            _freight_req(
                "F04",
                [AvailabilityRule(rule_id="f04-avail", resource_id="d9", allowed_slots=[3, 4, 5, 6])],
            ),
            True,
        ),
        EvalScenario(
            "F05",
            "freight",
            "Global max 3 routes hard cap",
            _freight_req(
                "F05",
                [MaxTasksRule(rule_id="f05-cap3", resource_id="*", max_tasks=3)],
            ),
            True,
        ),
        EvalScenario(
            "F06",
            "freight",
            "Zoe forbidden from Fri Hazmat",
            _freight_req(
                "F06",
                [AssignPairRule(rule_id="f06-forbid", kind="FORBID_ASSIGNMENT", resource_id="d10", task_id="r-fri-haz")],
            ),
            True,
        ),
        EvalScenario(
            "F07",
            "freight",
            "Multiple soft workload balancing rules",
            _freight_req(
                "F07",
                [
                    MaxTasksRule(rule_id="f07-s1", resource_id="d5", max_tasks=2, hard=False, weight=15),
                    MaxTasksRule(rule_id="f07-s2", resource_id="d7", max_tasks=2, hard=False, weight=15),
                    AvailabilityRule(rule_id="f07-s3", resource_id="d10", allowed_slots=[0, 2, 4], hard=False, weight=10),
                ],
            ),
            True,
        ),
        EvalScenario(
            "F08",
            "freight",
            "Devon LongHaul Tue & Thu pinned",
            _freight_req(
                "F08",
                [
                    AssignPairRule(rule_id="f08-tue", kind="REQUIRE_ASSIGNMENT", resource_id="d7", task_id="r-tue-lh"),
                    AssignPairRule(rule_id="f08-thu", kind="REQUIRE_ASSIGNMENT", resource_id="d7", task_id="r-thu-loc"),
                ],
            ),
            True,
        ),
        EvalScenario(
            "F09",
            "freight",
            "Chloe 2-day minimum rest gap",
            _freight_req(
                "F09",
                [NoBackToBackRule(rule_id="f09-gap2", resource_id="d6", min_gap_slots=2)],
            ),
            True,
        ),
        EvalScenario(
            "F10",
            "freight",
            "Two-driver team convoy route on Sunday",
            _freight_req(
                "F10",
                extra_tasks=[
                    Task(id="r-sun-team", name="Sun Team Convoy", slot=6, required_skills=["CDL"], required_resources=2)
                ],
            ),
            True,
        ),
        EvalScenario(
            "F11",
            "freight",
            "Elena Sat & Sun weekend off",
            _freight_req(
                "F11",
                [AvailabilityRule(rule_id="f11-wknd", resource_id="d2", allowed_slots=[0, 1, 2, 3, 4])],
            ),
            True,
        ),
        # --- 4 Infeasible Freight Scenarios ---
        EvalScenario(
            "F12",
            "freight",
            "Conflict: Sam Mon-Wed vs required Fri Hazmat",
            _freight_req(
                "F12",
                [AssignPairRule(rule_id="f12-sam-fri", kind="REQUIRE_ASSIGNMENT", resource_id="d1", task_id="r-fri-haz")],
            ),
            False,
            expected_conflict_ids=("f12-sam-fri", "rule-freight-sam-mon-wed"),
        ),
        EvalScenario(
            "F13",
            "freight",
            "Conflict: Elena forbidden vs required Sat Hazmat",
            _freight_req(
                "F13",
                [AssignPairRule(rule_id="f13-elena-sat", kind="REQUIRE_ASSIGNMENT", resource_id="d2", task_id="r-sat-haz")],
            ),
            False,
            expected_conflict_ids=("f13-elena-sat", "rule-freight-elena-forbid-sat"),
        ),
        EvalScenario(
            "F14",
            "freight",
            "Conflict: Global max 1 route for 24 routes / 10 drivers",
            _freight_req(
                "F14",
                [MaxTasksRule(rule_id="f14-max1", resource_id="*", max_tasks=1)],
            ),
            False,
            expected_conflict_ids=("f14-max1",),
        ),
        EvalScenario(
            "F15",
            "freight",
            "Conflict: Sam back-to-back Mon + Tue violation",
            _freight_req(
                "F15",
                [
                    AssignPairRule(rule_id="f15-mon", kind="REQUIRE_ASSIGNMENT", resource_id="d1", task_id="r-mon-loc"),
                    AssignPairRule(rule_id="f15-tue", kind="REQUIRE_ASSIGNMENT", resource_id="d1", task_id="r-tue-lh"),
                ],
            ),
            False,
            expected_conflict_ids=("f15-mon", "f15-tue", "rule-freight-rest-gap"),
        ),
        # --- 11 Feasible Clinic Scenarios ---
        EvalScenario("C01", "clinic", "Baseline weekly ICU rostering", _clinic_req("C01"), True),
        EvalScenario(
            "C02",
            "clinic",
            "Ethan Kim forbidden from Mon Night ICU",
            _clinic_req(
                "C02",
                [AssignPairRule(rule_id="c02-forbid", kind="FORBID_ASSIGNMENT", resource_id="c7", task_id="s-mon-night")],
            ),
            True,
        ),
        EvalScenario(
            "C03",
            "clinic",
            "Grace soft preference max 2 shifts",
            _clinic_req(
                "C03",
                [MaxTasksRule(rule_id="c03-soft", resource_id="c8", max_tasks=2, hard=False, weight=20)],
            ),
            True,
        ),
        EvalScenario(
            "C04",
            "clinic",
            "Carlos Vega available Mon-Thu only",
            _clinic_req(
                "C04",
                [AvailabilityRule(rule_id="c04-avail", resource_id="c5", allowed_slots=list(range(12)))],
            ),
            True,
        ),
        EvalScenario(
            "C05",
            "clinic",
            "Global max 3 shifts hard cap",
            _clinic_req(
                "C05",
                [MaxTasksRule(rule_id="c05-cap3", resource_id="*", max_tasks=3)],
            ),
            True,
        ),
        EvalScenario(
            "C06",
            "clinic",
            "Nora pinned to Wed Morning ICU",
            _clinic_req(
                "C06",
                [AssignPairRule(rule_id="c06-req", kind="REQUIRE_ASSIGNMENT", resource_id="c1", task_id="s-wed-am")],
            ),
            True,
        ),
        EvalScenario(
            "C07",
            "clinic",
            "Sofia forbidden from Tue Evening Triage",
            _clinic_req(
                "C07",
                [AssignPairRule(rule_id="c07-forbid", kind="FORBID_ASSIGNMENT", resource_id="c6", task_id="s-tue-pm")],
            ),
            True,
        ),
        EvalScenario(
            "C08",
            "clinic",
            "Soft preference against Night shifts for Ethan",
            _clinic_req(
                "C08",
                [
                    AvailabilityRule(
                        rule_id="c08-soft-day",
                        resource_id="c7",
                        allowed_slots=[d * 3 + s for d in range(7) for s in (0, 1)],
                        hard=False,
                        weight=15,
                    )
                ],
            ),
            True,
        ),
        EvalScenario(
            "C09",
            "clinic",
            "Priya max 3 shifts promoted to hard",
            _clinic_req(
                "C09",
                [MaxTasksRule(rule_id="c09-priya-hard", resource_id="c3", max_tasks=3, hard=True)],
            ),
            True,
        ),
        EvalScenario(
            "C10",
            "clinic",
            "Hannah required Fri Evening Triage",
            _clinic_req(
                "C10",
                [AssignPairRule(rule_id="c10-req", kind="REQUIRE_ASSIGNMENT", resource_id="c4", task_id="s-fri-pm")],
            ),
            True,
        ),
        EvalScenario(
            "C11",
            "clinic",
            "Grace 3-slot rest gap override",
            _clinic_req(
                "C11",
                [NoBackToBackRule(rule_id="c11-gap3", resource_id="c8", min_gap_slots=3)],
            ),
            True,
        ),
        # --- 4 Infeasible Clinic Scenarios ---
        EvalScenario(
            "C12",
            "clinic",
            "Conflict: Nora AM-only vs required Mon Night ICU",
            _clinic_req(
                "C12",
                [AssignPairRule(rule_id="c12-nora-night", kind="REQUIRE_ASSIGNMENT", resource_id="c1", task_id="s-mon-night")],
            ),
            False,
            expected_conflict_ids=("c12-nora-night", "rule-clinic-nora-am-only"),
        ),
        EvalScenario(
            "C13",
            "clinic",
            "Conflict: Liam max 0 shifts vs required Mon AM ICU",
            _clinic_req(
                "C13",
                [MaxTasksRule(rule_id="c13-liam-zero", resource_id="c2", max_tasks=0)],
            ),
            False,
            expected_conflict_ids=("c13-liam-zero", "rule-clinic-liam-mon-am"),
        ),
        EvalScenario(
            "C14",
            "clinic",
            "Conflict: Global max 2 shifts for 21 shifts / 8 clinicians",
            _clinic_req(
                "C14",
                [MaxTasksRule(rule_id="c14-max2", resource_id="*", max_tasks=2)],
            ),
            False,
            expected_conflict_ids=("c14-max2",),
        ),
        EvalScenario(
            "C15",
            "clinic",
            "Conflict: Liam Mon AM + Mon Night violates 2-slot rest gap",
            _clinic_req(
                "C15",
                [AssignPairRule(rule_id="c15-liam-night", kind="REQUIRE_ASSIGNMENT", resource_id="c2", task_id="s-mon-night")],
            ),
            False,
            expected_conflict_ids=("c15-liam-night", "rule-clinic-liam-mon-am", "rule-clinic-rest-gap"),
        ),
    ]
    assert len(scenarios) == 30
    return scenarios


def _percentile(sorted_values: list[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    idx = max(0, min(len(sorted_values) - 1, math.ceil(pct * len(sorted_values)) - 1))
    return sorted_values[idx]


def main() -> int:
    scenarios = build_eval_scenarios()
    feasible_count = 0
    feasible_passed = 0
    feasible_violations = 0
    greedy_violations_scenarios = 0

    infeasible_count = 0
    conflict_detected_count = 0
    solve_times_ms: list[float] = []

    failures: list[str] = []

    for sc in scenarios:
        resp = solve_schedule(sc.request)
        solve_times_ms.append(float(resp.solve_time_ms))

        if sc.expect_feasible:
            feasible_count += 1
            if resp.status in ("OPTIMAL", "FEASIBLE") and resp.verified_zero_violations:
                viols = verify_solution(sc.request, resp.assignments)
                if not viols:
                    feasible_passed += 1
                else:
                    feasible_violations += 1
                    failures.append(f"{sc.scenario_id}: verifier returned violations: {viols}")
            else:
                feasible_violations += 1
                failures.append(f"{sc.scenario_id}: expected feasible, got {resp.status}")

            greedy_assignments = _naive_greedy_schedule(sc.request)
            if verify_solution(sc.request, greedy_assignments):
                greedy_violations_scenarios += 1
        else:
            infeasible_count += 1
            if resp.status == "INFEASIBLE" and resp.conflicts:
                returned_ids = {c.rule_id for c in resp.conflicts}
                if all(exp in returned_ids for exp in sc.expected_conflict_ids):
                    conflict_detected_count += 1
                else:
                    failures.append(
                        f"{sc.scenario_id}: expected {sc.expected_conflict_ids} in {sorted(returned_ids)}"
                    )
            else:
                failures.append(
                    f"{sc.scenario_id}: expected INFEASIBLE with conflicts, got {resp.status} ({len(resp.conflicts)} conflicts)"
                )

    solve_times_sorted = sorted(solve_times_ms)
    mean_ms = statistics.mean(solve_times_sorted)
    p95_ms = _percentile(solve_times_sorted, 0.95)
    cadence_viol_rate = (feasible_violations / feasible_count) * 100.0
    greedy_viol_rate = (greedy_violations_scenarios / feasible_count) * 100.0
    conflict_acc = (conflict_detected_count / infeasible_count) * 100.0

    print("\n### CadenceSAT 30-Scenario Benchmark Results\n")
    print("| Metric | Naive Greedy Baseline | CadenceSAT (OR-Tools CP-SAT) |")
    print("| --- | --- | --- |")
    print(f"| Feasible Scenarios Solved | {feasible_count - greedy_violations_scenarios}/{feasible_count} | {feasible_passed}/{feasible_count} |")
    print(f"| Hard-Constraint Violation Rate | {greedy_viol_rate:.1f}% | {cadence_viol_rate:.1f}% |")
    print(f"| Exact Infeasibility Conflict Core ({infeasible_count} tests) | 0.0% (no diagnostics) | {conflict_acc:.1f}% ({conflict_detected_count}/{infeasible_count}) |")
    print(f"| Mean Solve Latency | - | {mean_ms:.1f} ms |")
    print(f"| P95 Solve Latency | - | {p95_ms:.1f} ms |\n")

    if failures:
        print("FAILURES:")
        for fail in failures:
            print(f" - {fail}")
        return 1

    print("ALL 30/30 BENCHMARK SCENARIOS PASSED.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
