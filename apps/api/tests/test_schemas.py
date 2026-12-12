"""Tests for Pydantic v2 ConstraintIR and SolveRequest validation."""

import pytest
from pydantic import ValidationError

from cadence_sat.schemas.ir import (
    AssignPairRule,
    AvailabilityRule,
    MaxTasksRule,
    NoBackToBackRule,
    Resource,
    SolveRequest,
    Task,
)


def _sample_resources() -> list[Resource]:
    return [
        Resource(id="r1", name="Driver Sam", skills=["CDL"]),
        Resource(id="r2", name="Driver Elena", skills=["CDL", "Hazmat"]),
    ]


def _sample_tasks() -> list[Task]:
    return [
        Task(id="t1", name="Route 1", slot=0, required_skills=["CDL"]),
        Task(id="t2", name="Route 2", slot=1, required_skills=["Hazmat"]),
    ]


def test_discriminated_union_and_valid_request() -> None:
    req = SolveRequest(
        scenario_name="valid",
        domain="freight",
        resources=_sample_resources(),
        tasks=_sample_tasks(),
        rules=[
            AvailabilityRule(rule_id="a1", resource_id="r1", allowed_slots=[0, 1]),
            MaxTasksRule(rule_id="m1", resource_id="*", max_tasks=2),
            AssignPairRule(
                rule_id="p1",
                kind="REQUIRE_ASSIGNMENT",
                resource_id="r2",
                task_id="t2",
            ),
            NoBackToBackRule(rule_id="n1", resource_id="*", min_gap_slots=1),
        ],
    )
    assert len(req.rules) == 4


def test_rejects_duplicate_ids_and_unknown_references() -> None:
    with pytest.raises(ValidationError, match="Duplicate resource IDs"):
        SolveRequest(
            scenario_name="dup-res",
            resources=[
                Resource(id="r1", name="A"),
                Resource(id="r1", name="B"),
            ],
            tasks=_sample_tasks(),
        )

    with pytest.raises(ValidationError, match="unknown resource"):
        SolveRequest(
            scenario_name="bad-ref",
            resources=_sample_resources(),
            tasks=_sample_tasks(),
            rules=[MaxTasksRule(rule_id="m1", resource_id="missing", max_tasks=1)],
        )

    with pytest.raises(ValidationError, match="unknown task"):
        SolveRequest(
            scenario_name="bad-task-ref",
            resources=_sample_resources(),
            tasks=_sample_tasks(),
            rules=[
                AssignPairRule(
                    rule_id="p1",
                    kind="FORBID_ASSIGNMENT",
                    resource_id="r1",
                    task_id="missing-task",
                )
            ],
        )


def test_rejects_oversized_problem_for_render_ram_safety() -> None:
    too_many_resources = [Resource(id=f"r{i}", name=f"R{i}") for i in range(101)]
    with pytest.raises(ValidationError):
        SolveRequest(
            scenario_name="too-many-res",
            resources=too_many_resources,
            tasks=_sample_tasks(),
        )

    too_many_tasks = [Task(id=f"t{i}", name=f"T{i}", slot=i) for i in range(201)]
    with pytest.raises(ValidationError):
        SolveRequest(
            scenario_name="too-many-tasks",
            resources=_sample_resources(),
            tasks=too_many_tasks,
        )
