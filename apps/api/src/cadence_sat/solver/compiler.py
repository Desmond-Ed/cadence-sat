"""Compile validated ConstraintIR into an OR-Tools CP-SAT model with assumption literals."""

from dataclasses import dataclass

from ortools.sat.python import cp_model

from cadence_sat.schemas.ir import (
    AssignPairRule,
    AvailabilityRule,
    ConstraintRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    SolveRequest,
    Task,
)


@dataclass(frozen=True)
class AssumptionMeta:
    """Metadata mapping a CP-SAT assumption literal back to its rule or base invariant."""

    rule_id: str
    source_text: str
    explanation: str
    is_user_rule: bool
    kind: str = "BASE"


@dataclass
class CompiledModel:
    """Container holding the compiled CP-SAT model, decision vars, and assumption map."""

    model: cp_model.CpModel
    x_vars: dict[tuple[str, str], cp_model.IntVar]
    assumption_map: dict[int, AssumptionMeta]
    soft_penalties: list[cp_model.LinearExpr]


def _register_assumption(
    model: cp_model.CpModel,
    assumption_map: dict[int, AssumptionMeta],
    var_name: str,
    meta: AssumptionMeta,
) -> cp_model.IntVar:
    """Create a boolean assumption literal, register it on the model, and store metadata."""
    lit = model.new_bool_var(var_name)
    model.add_assumptions([lit])
    assumption_map[lit.index] = meta
    return lit


def _describe_rule(rule: ConstraintRule) -> str:
    """Generate a concise human-readable description of a ConstraintRule."""
    if rule.source_text.strip():
        return rule.source_text.strip()
    if isinstance(rule, AvailabilityRule):
        return f"Resource '{rule.resource_id}' restricted to slots {rule.allowed_slots}."
    if isinstance(rule, MaxTasksRule):
        target = "every resource" if rule.resource_id == "*" else f"resource '{rule.resource_id}'"
        return f"Maximum {rule.max_tasks} assigned tasks for {target}."
    if isinstance(rule, AssignPairRule):
        verb = "must be assigned to" if rule.kind == "REQUIRE_ASSIGNMENT" else "is forbidden from"
        return f"Resource '{rule.resource_id}' {verb} task '{rule.task_id}'."
    target = "every resource" if rule.resource_id == "*" else f"resource '{rule.resource_id}'"
    return f"Minimum gap of {rule.min_gap_slots} slot(s) between tasks for {target}."


def _compile_user_rule(
    model: cp_model.CpModel,
    rule: ConstraintRule,
    resources: list[Resource],
    resource_by_id: dict[str, Resource],
    tasks: list[Task],
    x_vars: dict[tuple[str, str], cp_model.IntVar],
    assumption_map: dict[int, AssumptionMeta],
    soft_penalties: list[cp_model.LinearExpr],
    include_assumptions: bool,
) -> None:
    """Compile a single hard or soft ConstraintRule into CP-SAT constraints."""
    hard_lit: cp_model.IntVar | None = None
    if rule.hard and include_assumptions:
        hard_lit = _register_assumption(
            model,
            assumption_map,
            f"assume_rule_{rule.rule_id}",
            AssumptionMeta(
                rule_id=rule.rule_id,
                source_text=rule.source_text or _describe_rule(rule),
                explanation=f"Conflicting constraint ({rule.kind}): {_describe_rule(rule)}",
                is_user_rule=True,
                kind=rule.kind,
            ),
        )

    def _add_gated(ct: cp_model.Constraint, enforcer: cp_model.IntVar | None) -> None:
        if enforcer is not None:
            ct.only_enforce_if(enforcer)

    if isinstance(rule, AvailabilityRule):
        allowed = set(rule.allowed_slots)
        disallowed_tasks = [t for t in tasks if t.slot not in allowed]
        if not disallowed_tasks:
            return
        if rule.hard:
            for task in disallowed_tasks:
                _add_gated(model.add(x_vars[(rule.resource_id, task.id)] == 0), hard_lit)
        else:
            viol = model.new_bool_var(f"viol_{rule.rule_id}")
            for task in disallowed_tasks:
                model.add(x_vars[(rule.resource_id, task.id)] == 0).only_enforce_if(viol.negated())
            soft_penalties.append(rule.weight * viol)
        return

    if isinstance(rule, MaxTasksRule):
        targets = resources if rule.resource_id == "*" else [resource_by_id[rule.resource_id]]
        for res in targets:
            total_expr = sum(x_vars[(res.id, t.id)] for t in tasks)
            if rule.hard:
                _add_gated(model.add(total_expr <= rule.max_tasks), hard_lit)
            else:
                viol = model.new_bool_var(f"viol_{rule.rule_id}_{res.id}")
                model.add(total_expr <= rule.max_tasks).only_enforce_if(viol.negated())
                soft_penalties.append(rule.weight * viol)
        if rule.hard and rule.resource_id == "*":
            aggregate_expr = sum(
                x_vars[(res.id, t.id)] for res in resources for t in tasks
            )
            _add_gated(
                model.add(aggregate_expr <= len(resources) * rule.max_tasks),
                hard_lit,
            )
        return

    if isinstance(rule, AssignPairRule):
        target_val = 1 if rule.kind == "REQUIRE_ASSIGNMENT" else 0
        var = x_vars[(rule.resource_id, rule.task_id)]
        if rule.hard:
            _add_gated(model.add(var == target_val), hard_lit)
        else:
            viol = model.new_bool_var(f"viol_{rule.rule_id}")
            model.add(var == target_val).only_enforce_if(viol.negated())
            soft_penalties.append(rule.weight * viol)
        return

    if isinstance(rule, NoBackToBackRule):
        targets = resources if rule.resource_id == "*" else [resource_by_id[rule.resource_id]]
        conflicting_pairs: list[tuple[Task, Task]] = []
        for idx, t1 in enumerate(tasks):
            for t2 in tasks[idx + 1 :]:
                gap = abs(t1.slot - t2.slot)
                if 0 < gap <= rule.min_gap_slots:
                    conflicting_pairs.append((t1, t2))
        if not conflicting_pairs:
            return
        for res in targets:
            if rule.hard:
                for t1, t2 in conflicting_pairs:
                    ct = model.add(x_vars[(res.id, t1.id)] + x_vars[(res.id, t2.id)] <= 1)
                    _add_gated(ct, hard_lit)
            else:
                viol = model.new_bool_var(f"viol_{rule.rule_id}_{res.id}")
                for t1, t2 in conflicting_pairs:
                    model.add(
                        x_vars[(res.id, t1.id)] + x_vars[(res.id, t2.id)] <= 1
                    ).only_enforce_if(viol.negated())
                soft_penalties.append(rule.weight * viol)


def compile_model(
    request: SolveRequest,
    *,
    include_user_assumptions: bool = True,
    include_base_assumptions: bool = False,
    include_user_rules: bool = True,
    include_objective: bool = True,
) -> CompiledModel:
    """Compile a SolveRequest into an OR-Tools CpModel with assumption literals."""
    model = cp_model.CpModel()
    x_vars: dict[tuple[str, str], cp_model.IntVar] = {}
    assumption_map: dict[int, AssumptionMeta] = {}
    soft_penalties: list[cp_model.LinearExpr] = []

    for res in request.resources:
        for task in request.tasks:
            x_vars[(res.id, task.id)] = model.new_bool_var(f"x_{res.id}_{task.id}")

    resource_by_id = {res.id: res for res in request.resources}

    # 1. Base structural constraints (gated only during Tier B base diagnostics)
    for task in request.tasks:
        cov_lit = (
            _register_assumption(
                model,
                assumption_map,
                f"assume_base_cov_{task.id}",
                AssumptionMeta(
                    rule_id=f"BASE_COVERAGE:{task.id}",
                    source_text=(
                        f"Task '{task.name}' requires {task.required_resources} resource(s)"
                    ),
                    explanation=(
                        f"Task '{task.name}' (slot {task.slot}) requires "
                        f"{task.required_resources} qualified, available resource(s)."
                    ),
                    is_user_rule=False,
                ),
            )
            if include_base_assumptions
            else None
        )
        cov_ct = model.add(
            sum(x_vars[(res.id, task.id)] for res in request.resources) == task.required_resources
        )
        if cov_lit is not None:
            cov_ct.only_enforce_if(cov_lit)

        required_skill_set = set(task.required_skills)
        ineligible_skill_res = [
            res for res in request.resources if not required_skill_set.issubset(set(res.skills))
        ]
        if ineligible_skill_res:
            skill_lit = (
                _register_assumption(
                    model,
                    assumption_map,
                    f"assume_base_skill_{task.id}",
                    AssumptionMeta(
                        rule_id=f"BASE_SKILL:{task.id}",
                        source_text=(
                            f"Task '{task.name}' requires skills {sorted(required_skill_set)}"
                        ),
                        explanation=(
                            f"Task '{task.name}' restricts assignment to resources holding skills "
                            f"{sorted(required_skill_set)}."
                        ),
                        is_user_rule=False,
                    ),
                )
                if include_base_assumptions
                else None
            )
            for res in ineligible_skill_res:
                skill_ct = model.add(x_vars[(res.id, task.id)] == 0)
                if skill_lit is not None:
                    skill_ct.only_enforce_if(skill_lit)

        unavailable_res = [
            res
            for res in request.resources
            if res.available_slots and task.slot not in res.available_slots
        ]
        if unavailable_res:
            avail_lit = (
                _register_assumption(
                    model,
                    assumption_map,
                    f"assume_base_avail_{task.id}",
                    AssumptionMeta(
                        rule_id=f"BASE_AVAILABILITY:{task.id}",
                        source_text=f"Base resource availability for slot {task.slot}",
                        explanation=(
                            f"Some resources are unavailable during slot {task.slot} "
                            f"for task '{task.name}'."
                        ),
                        is_user_rule=False,
                    ),
                )
                if include_base_assumptions
                else None
            )
            for res in unavailable_res:
                avail_ct = model.add(x_vars[(res.id, task.id)] == 0)
                if avail_lit is not None:
                    avail_ct.only_enforce_if(avail_lit)

    # 2. No double-booking in the same discrete slot
    tasks_by_slot: dict[int, list[Task]] = {}
    for task in request.tasks:
        tasks_by_slot.setdefault(task.slot, []).append(task)

    for slot, slot_tasks in tasks_by_slot.items():
        if len(slot_tasks) < 2:
            continue
        for res in request.resources:
            db_lit = (
                _register_assumption(
                    model,
                    assumption_map,
                    f"assume_base_nodb_{res.id}_{slot}",
                    AssumptionMeta(
                        rule_id=f"BASE_NO_DOUBLE_BOOK:{res.id}:slot_{slot}",
                        source_text=f"{res.name} cannot work multiple tasks in slot {slot}",
                        explanation=(
                            f"Resource '{res.name}' cannot be double-booked in slot {slot}."
                        ),
                        is_user_rule=False,
                    ),
                )
                if include_base_assumptions
                else None
            )
            db_ct = model.add(sum(x_vars[(res.id, t.id)] for t in slot_tasks) <= 1)
            if db_lit is not None:
                db_ct.only_enforce_if(db_lit)

    # 3. User-defined ConstraintIR rules
    if include_user_rules:
        for rule in request.rules:
            _compile_user_rule(
                model=model,
                rule=rule,
                resources=request.resources,
                resource_by_id=resource_by_id,
                tasks=request.tasks,
                x_vars=x_vars,
                assumption_map=assumption_map,
                soft_penalties=soft_penalties,
                include_assumptions=include_user_assumptions,
            )

    if include_objective and soft_penalties:
        model.minimize(sum(soft_penalties))

    return CompiledModel(
        model=model,
        x_vars=x_vars,
        assumption_map=assumption_map,
        soft_penalties=soft_penalties,
    )
