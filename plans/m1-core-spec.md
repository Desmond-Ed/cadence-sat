# Milestone 1 Core Specification — CadenceSAT v1.0

## 1. Objective
Scaffold the CadenceSAT repository (`apps/api`, `apps/web`, `migrations/`, `benchmarks/`), freeze the Pydantic v2 `ConstraintIR` and CP-SAT solver contracts, create seeded Freight Dispatch and Clinic Rostering fixtures, and verify a passing `pytest` + `mypy --strict` + Vite build baseline.

## 2. Repository Layout & Tooling
- **Backend (`apps/api`):** Python 3.12+, `uv` or `pip`, FastAPI, Pydantic v2, `ortools>=9.15`, `httpx`, `psycopg[binary]`, `pytest`, `mypy`, `ruff`.
- **Frontend (`apps/web`):** `pnpm`, Vite + React + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) + Tailwind CSS.
- **Database (`migrations/`):** `0001_init.sql` for Neon Free Postgres.

## 3. Canonical Domain & ConstraintIR Schemas (`apps/api/src/cadence_sat/schemas/ir.py`)
```python
from typing import Literal, Annotated, Union
from pydantic import BaseModel, Field

class Resource(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    name: str
    skills: list[str] = Field(default_factory=list)
    available_slots: list[int] = Field(default_factory=list)  # slot indices 0..N-1

class Task(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    name: str
    slot: int = Field(..., ge=0)
    required_skills: list[str] = Field(default_factory=list)
    required_resources: int = Field(default=1, ge=1, le=10)

class AvailabilityRule(BaseModel):
    rule_id: str
    kind: Literal["AVAILABILITY"] = "AVAILABILITY"
    resource_id: str
    allowed_slots: list[int]
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""

class MaxTasksRule(BaseModel):
    rule_id: str
    kind: Literal["MAX_TASKS"] = "MAX_TASKS"
    resource_id: str
    max_tasks: int = Field(..., ge=0)
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""

class AssignPairRule(BaseModel):
    rule_id: str
    kind: Literal["REQUIRE_ASSIGNMENT", "FORBID_ASSIGNMENT"]
    resource_id: str
    task_id: str
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""

class NoBackToBackRule(BaseModel):
    rule_id: str
    kind: Literal["NO_BACK_TO_BACK"] = "NO_BACK_TO_BACK"
    resource_id: str  # or "*" for all resources
    min_gap_slots: int = Field(default=1, ge=1, le=10)
    hard: bool = True
    weight: int = Field(default=10, ge=1, le=100)
    source_text: str = ""

ConstraintRule = Annotated[
    Union[AvailabilityRule, MaxTasksRule, AssignPairRule, NoBackToBackRule],
    Field(discriminator="kind"),
]

class SolveRequest(BaseModel):
    scenario_name: str
    domain: Literal["freight", "clinic", "custom"] = "freight"
    resources: list[Resource] = Field(..., min_length=1, max_length=100)
    tasks: list[Task] = Field(..., min_length=1, max_length=200)
    rules: list[ConstraintRule] = Field(default_factory=list, max_length=200)
    time_limit_seconds: float = Field(default=3.0, gt=0.0, le=5.0)

class Assignment(BaseModel):
    task_id: str
    resource_id: str
    slot: int

class ConflictItem(BaseModel):
    rule_id: str
    source_text: str
    explanation: str

class SolveResponse(BaseModel):
    status: Literal["OPTIMAL", "FEASIBLE", "INFEASIBLE", "MODEL_INVALID", "UNKNOWN"]
    solve_time_ms: int
    verified_zero_violations: bool
    assignments: list[Assignment] = Field(default_factory=list)
    soft_penalty_score: int = 0
    conflicts: list[ConflictItem] = Field(default_factory=list)
    suggested_relaxations: list[str] = Field(default_factory=list)
```

## 4. Built-in Seeded Demo Datasets (`apps/api/src/cadence_sat/fixtures/templates.py`)
1. **Freight & Fleet Dispatch (`freight_weekly`):** 10 drivers (with CDL/Hazmat skills and Mon–Sun availability), 24 weekly routes across 7 day-slots, plus 5 realistic baseline rules (max 4 routes/week, Hazmat skill match, no back-to-back overnight hauls).
2. **Clinic Nurse Rostering (`clinic_icu`):** 8 clinicians (RN/ICU/Triage certs), 21 shifts (7 days × Morning/Evening/Night), plus rest-gap and coverage rules.

## 5. Neon Postgres Schema (`migrations/0001_init.sql`)
```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  request_json JSONB NOT NULL,
  response_json JSONB NOT NULL,
  status TEXT NOT NULL,
  solve_time_ms INT NOT NULL,
  verified_zero_violations BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schedules_created_at ON schedules (created_at DESC);
```

## 6. Milestone 1 Acceptance Criteria
1. `apps/api` installs cleanly (`ortools>=9.15`, `fastapi`, `pydantic>=2`, `pytest`, `mypy`, `ruff`).
2. `GET /api/v1/health` returns `{ "status": "ok", "solver": "ortools-cp-sat" }` and `GET /api/v1/templates` returns both seeded Freight and Clinic templates.
3. `apps/web` Vite + React + Tailwind scaffold builds cleanly (`pnpm build`).
4. `migrations/0001_init.sql` is syntactically valid PostgreSQL.
5. `pytest && mypy src && ruff check src` exits `0` in `apps/api`.
