"""Independent pure-Python post-solve verifier (zero OR-Tools imports)."""

from collections import defaultdict

from cadence_sat.schemas.ir import (
    Assignment,
    AssignPairRule,
    AvailabilityRule,
    MaxTasksRule,
    NoBackToBackRule,
    SolveRequest,
)


def verify_solution(request: SolveRequest, assignments: list[Assignment]) -> list[str]:
    """Verify 0 hard-constraint violations independently of CP-SAT variables.

    Returns a list of human-readable violation strings (empty list means 0 violations).
    """
    violations: list[str] = []
    resource_by_id = {r.id: r for r in request.resources}
    task_by_id = {t.id: t for t in request.tasks}

    assigned_pairs: set[tuple[str, str]] = set()
    res_to_tasks: dict[str, list[str]] = defaultdict(list)
    task_to_resources: dict[str, list[str]] = defaultdict(list)
    res_slot_counts: dict[tuple[str, int], int] = defaultdict(int)

    for item in assignments:
        if item.resource_id not in resource_by_id:
            violations.append(f"Assignment references unknown resource '{item.resource_id}'.")
            continue
        if item.task_id not in task_by_id:
            violations.append(f"Assignment references unknown task '{item.task_id}'.")
            continue

        task = task_by_id[item.task_id]
        resource = resource_by_id[item.resource_id]

        if item.slot != task.slot:
            violations.append(
                f"Assignment slot mismatch for task '{task.id}': "
                f"got {item.slot}, expected {task.slot}."
            )

        pair = (resource.id, task.id)
        if pair in assigned_pairs:
            violations.append(
                f"Duplicate assignment for resource '{resource.id}' and task '{task.id}'."
            )
            continue
        assigned_pairs.add(pair)

        res_to_tasks[resource.id].append(task.id)
        task_to_resources[task.id].append(resource.id)
        res_slot_counts[(resource.id, task.slot)] += 1

        # Skill eligibility
        missing_skills = set(task.required_skills) - set(resource.skills)
        if missing_skills:
            violations.append(
                f"Resource '{resource.id}' lacks required skills {sorted(missing_skills)} "
                f"for task '{task.id}'."
            )

        # Base resource availability
        if resource.available_slots and task.slot not in resource.available_slots:
            violations.append(
                f"Resource '{resource.id}' is unavailable at slot {task.slot} for task '{task.id}'."
            )

    # Exact task coverage
    for task in request.tasks:
        assigned_count = len(task_to_resources[task.id])
        if assigned_count != task.required_resources:
            violations.append(
                f"Task '{task.id}' coverage mismatch: assigned {assigned_count}, "
                f"required {task.required_resources}."
            )

    # Zero double-booking per slot
    for (res_id, slot), count in res_slot_counts.items():
        if count > 1:
            violations.append(
                f"Double-booking detected: resource '{res_id}' assigned "
                f"{count} times in slot {slot}."
            )

    # Hard user ConstraintRules
    for rule in request.rules:
        if not rule.hard:
            continue

        if isinstance(rule, AvailabilityRule):
            allowed = set(rule.allowed_slots)
            for tid in res_to_tasks[rule.resource_id]:
                slot = task_by_id[tid].slot
                if slot not in allowed:
                    violations.append(
                        f"Hard rule '{rule.rule_id}' violated: resource '{rule.resource_id}' "
                        f"assigned to '{tid}' at disallowed slot {slot}."
                    )

        elif isinstance(rule, MaxTasksRule):
            targets = (
                [r.id for r in request.resources]
                if rule.resource_id == "*"
                else [rule.resource_id]
            )
            for rid in targets:
                count = len(res_to_tasks[rid])
                if count > rule.max_tasks:
                    violations.append(
                        f"Hard rule '{rule.rule_id}' violated: resource '{rid}' assigned "
                        f"{count} tasks, exceeding max {rule.max_tasks}."
                    )

        elif isinstance(rule, AssignPairRule):
            pair = (rule.resource_id, rule.task_id)
            if rule.kind == "REQUIRE_ASSIGNMENT" and pair not in assigned_pairs:
                violations.append(
                    f"Hard rule '{rule.rule_id}' violated: required assignment "
                    f"({rule.resource_id}, {rule.task_id}) missing."
                )
            elif rule.kind == "FORBID_ASSIGNMENT" and pair in assigned_pairs:
                violations.append(
                    f"Hard rule '{rule.rule_id}' violated: forbidden assignment "
                    f"({rule.resource_id}, {rule.task_id}) present."
                )

        elif isinstance(rule, NoBackToBackRule):
            targets = (
                [r.id for r in request.resources]
                if rule.resource_id == "*"
                else [rule.resource_id]
            )
            for rid in targets:
                slots = sorted(task_by_id[tid].slot for tid in res_to_tasks[rid])
                for idx in range(len(slots)):
                    for jdx in range(idx + 1, len(slots)):
                        gap = slots[jdx] - slots[idx]
                        if 0 < gap <= rule.min_gap_slots:
                            violations.append(
                                f"Hard rule '{rule.rule_id}' violated: resource '{rid}' "
                                f"has tasks at slots {slots[idx]} and {slots[jdx]} "
                                f"(gap {gap} <= {rule.min_gap_slots})."
                            )

    return violations


def compute_soft_penalty(request: SolveRequest, assignments: list[Assignment]) -> int:
    """Independently compute the total soft-rule penalty for an assignment set."""
    task_by_id = {t.id: t for t in request.tasks}
    assigned_pairs = {(a.resource_id, a.task_id) for a in assignments}
    res_to_tasks: dict[str, list[str]] = defaultdict(list)
    for item in assignments:
        res_to_tasks[item.resource_id].append(item.task_id)

    total_penalty = 0
    for rule in request.rules:
        if rule.hard:
            continue

        if isinstance(rule, AvailabilityRule):
            allowed = set(rule.allowed_slots)
            if any(task_by_id[tid].slot not in allowed for tid in res_to_tasks[rule.resource_id]):
                total_penalty += rule.weight

        elif isinstance(rule, MaxTasksRule):
            targets = (
                [r.id for r in request.resources]
                if rule.resource_id == "*"
                else [rule.resource_id]
            )
            for rid in targets:
                if len(res_to_tasks[rid]) > rule.max_tasks:
                    total_penalty += rule.weight

        elif isinstance(rule, AssignPairRule):
            pair = (rule.resource_id, rule.task_id)
            if (rule.kind == "REQUIRE_ASSIGNMENT" and pair not in assigned_pairs) or (
                rule.kind == "FORBID_ASSIGNMENT" and pair in assigned_pairs
            ):
                total_penalty += rule.weight

        elif isinstance(rule, NoBackToBackRule):
            targets = (
                [r.id for r in request.resources]
                if rule.resource_id == "*"
                else [rule.resource_id]
            )
            for rid in targets:
                slots = sorted(task_by_id[tid].slot for tid in res_to_tasks[rid])
                violated = False
                for idx in range(len(slots)):
                    for jdx in range(idx + 1, len(slots)):
                        gap = slots[jdx] - slots[idx]
                        if 0 < gap <= rule.min_gap_slots:
                            violated = True
                            break
                    if violated:
                        break
                if violated:
                    total_penalty += rule.weight

    return total_penalty
