"""Frozen ConstraintIR, solver request/response, and template schemas."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator


class Resource(BaseModel):
    """A schedulable agent or asset (driver, clinician, vehicle)."""

    id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=128)
    skills: list[str] = Field(default_factory=list)
    available_slots: list[int] = Field(default_factory=list)


class Task(BaseModel):
    """A task or shift at a discrete integer slot requiring skilled resources."""

    id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=128)
    slot: int = Field(..., ge=0)
    required_skills: list[str] = Field(default_factory=list)
    required_resources: int = Field(default=1, ge=1, le=10)


class AvailabilityRule(BaseModel):
    """Restrict a resource to a set of allowed slot indices."""

    rule_id: str = Field(..., min_length=1, max_length=64)
    kind: Literal["AVAILABILITY"] = "AVAILABILITY"
    resource_id: str = Field(..., min_length=1, max_length=64)
    allowed_slots: list[int]
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""


class MaxTasksRule(BaseModel):
    """Cap total tasks assigned to a resource (or '*' for every resource)."""

    rule_id: str = Field(..., min_length=1, max_length=64)
    kind: Literal["MAX_TASKS"] = "MAX_TASKS"
    resource_id: str = Field(..., min_length=1, max_length=64)
    max_tasks: int = Field(..., ge=0)
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""


class AssignPairRule(BaseModel):
    """Force or forbid assigning a specific resource to a specific task."""

    rule_id: str = Field(..., min_length=1, max_length=64)
    kind: Literal["REQUIRE_ASSIGNMENT", "FORBID_ASSIGNMENT"]
    resource_id: str = Field(..., min_length=1, max_length=64)
    task_id: str = Field(..., min_length=1, max_length=64)
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""


class NoBackToBackRule(BaseModel):
    """Enforce a minimum slot gap between any two tasks for a resource (or '*')."""

    rule_id: str = Field(..., min_length=1, max_length=64)
    kind: Literal["NO_BACK_TO_BACK"] = "NO_BACK_TO_BACK"
    resource_id: str = Field(..., min_length=1, max_length=64)
    min_gap_slots: int = Field(default=1, ge=1, le=10)
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""


ConstraintRule = Annotated[
    AvailabilityRule | MaxTasksRule | AssignPairRule | NoBackToBackRule,
    Field(discriminator="kind"),
]


class TranslateRequest(BaseModel):
    """Natural-language rule compilation request."""

    natural_language: str = Field(..., min_length=3, max_length=2000)
    resources: list[Resource] = Field(..., min_length=1, max_length=100)
    tasks: list[Task] = Field(..., min_length=1, max_length=200)


class TranslateResponse(BaseModel):
    """Validated ConstraintIR rules compiled from natural language."""

    rules: list[ConstraintRule]
    warnings: list[str] = Field(default_factory=list)
    compiler_mode: Literal["llm", "deterministic_fallback"]
    retries_used: int = Field(default=0, ge=0)


class SolveRequest(BaseModel):
    """Bounded CP-SAT solve request."""

    scenario_name: str = Field(..., min_length=1, max_length=128)
    domain: Literal["freight", "clinic", "custom"] = "freight"
    resources: list[Resource] = Field(..., min_length=1, max_length=100)
    tasks: list[Task] = Field(..., min_length=1, max_length=200)
    rules: list[ConstraintRule] = Field(default_factory=list, max_length=200)
    time_limit_seconds: float = Field(default=3.0, gt=0.0, le=5.0)

    @model_validator(mode="after")
    def validate_referential_integrity(self) -> "SolveRequest":
        """Ensure resource, task, and rule IDs are unique and rule references exist."""
        resource_ids = [r.id for r in self.resources]
        if len(resource_ids) != len(set(resource_ids)):
            raise ValueError("Duplicate resource IDs are not allowed.")
        resource_id_set = set(resource_ids)

        task_ids = [t.id for t in self.tasks]
        if len(task_ids) != len(set(task_ids)):
            raise ValueError("Duplicate task IDs are not allowed.")
        task_id_set = set(task_ids)

        rule_ids = [rule.rule_id for rule in self.rules]
        if len(rule_ids) != len(set(rule_ids)):
            raise ValueError("Duplicate rule_id values are not allowed.")

        for rule in self.rules:
            if isinstance(rule, (MaxTasksRule, NoBackToBackRule)):
                if rule.resource_id != "*" and rule.resource_id not in resource_id_set:
                    raise ValueError(
                        f"Rule '{rule.rule_id}' references unknown resource '{rule.resource_id}'."
                    )
            elif rule.resource_id not in resource_id_set:
                raise ValueError(
                    f"Rule '{rule.rule_id}' references unknown resource '{rule.resource_id}'."
                )

            if isinstance(rule, AssignPairRule) and rule.task_id not in task_id_set:
                raise ValueError(
                    f"Rule '{rule.rule_id}' references unknown task '{rule.task_id}'."
                )

        return self


class Assignment(BaseModel):
    """A single resource-to-task assignment produced by the solver."""

    task_id: str
    resource_id: str
    slot: int


class ConflictItem(BaseModel):
    """An exact rule or structural invariant in the minimal infeasibility core."""

    rule_id: str
    source_text: str
    explanation: str


class SolveResponse(BaseModel):
    """Exact CP-SAT solver result with independent verification and conflict core."""

    status: Literal["OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID", "UNKNOWN"]
    solve_time_ms: int = Field(..., ge=0)
    verified_zero_violations: bool
    assignments: list[Assignment] = Field(default_factory=list)
    soft_penalty_score: int = Field(default=0, ge=0)
    conflicts: list[ConflictItem] = Field(default_factory=list)
    suggested_relaxations: list[str] = Field(default_factory=list)


class ScenarioTemplate(BaseModel):
    """Pre-loaded domain template exposed to the UI."""

    id: str
    title: str
    description: str
    domain: Literal["freight", "clinic"]
    slot_labels: list[str]
    resources: list[Resource]
    tasks: list[Task]
    rules: list[ConstraintRule]
    sample_prompts: list[str] = Field(default_factory=list)


class ScheduleRecord(BaseModel):
    """Persisted schedule summary returned by GET /api/v1/schedules."""

    id: str
    scenario_name: str
    domain: Literal["freight", "clinic", "custom"]
    status: Literal["OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID", "UNKNOWN"]
    solve_time_ms: int
    verified_zero_violations: bool
    assignment_count: int
    conflict_count: int
    created_at: datetime
