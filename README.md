# CadenceSAT (`cadence-sat`)

[![CI](https://github.com/Desmond-Ed/cadence-sat/actions/workflows/ci.yml/badge.svg)](https://github.com/Desmond-Ed/cadence-sat/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Cloudflare%20Pages-F38020?logo=cloudflare&logoColor=white)](https://cadence-sat.pages.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Neuro-Symbolic Constraint Scheduler ("Natural Language → Exact Solver")** powered by **Google OR-Tools CP-SAT**, **FastAPI**, **Pydantic v2**, and **React + TypeScript**.

LLMs never generate or edit schedules directly. Instead, CadenceSAT compiles natural-language scheduling rules into a strictly typed `ConstraintIR`, solves the exact combinatorial optimization problem with **OR-Tools CP-SAT**, verifies **0 hard-constraint violations** independently in pure Python, and isolates minimal mathematical conflict cores via CP-SAT's **Assumptions API (`add_assumptions` + `sufficient_assumptions_for_infeasibility`)**.

---

## Live Production Demo (60-Second Reviewer Walkthrough)

- **Web Scheduler UI (Cloudflare Pages):** [https://cadence-sat.pages.dev](https://cadence-sat.pages.dev)
- **CP-SAT Solver API (Render Free):** [https://cadence-sat-api.onrender.com/api/v1/health](https://cadence-sat-api.onrender.com/api/v1/health) *(note: Render free tier may take ~20–30s on first cold wake-up)*

1. **Select a seeded scenario:** Choose **Freight & Fleet Dispatch** (`freight_weekly`) or **Clinic ICU Rostering** (`clinic_icu`).
2. **Add a natural-language rule:** Type a constraint (e.g., *"Driver Sam can only work Mon-Wed"* or *"Max 2 tasks per driver"*) and compile it into validated `ConstraintIR` JSON.
3. **Solve & inspect the Gantt:** Click **Solve** to run OR-Tools CP-SAT with independent pure-Python verification (`0` hard-constraint violations).
4. **Trigger a conflict core:** Add an intentionally contradictory rule to see CP-SAT isolate the exact minimal conflicting rules via `sufficient_assumptions_for_infeasibility()`.
5. **Export:** Download the solved roster directly as **CSV** or **iCal (`.ics`)**.

---

## Architecture

```mermaid
flowchart LR
    User["Operations Manager\n(Freight Fleet or Clinic Roster UI)"] -->|"Natural Language Rule\n'Driver Sam can only work Mon-Wed'"| Web["Interactive Gantt & Rule UI\n(Cloudflare Pages + React)"]

    Web -->|"POST /api/v1/translate & /solve"| API["Neuro-Symbolic Solver API\n(Render Free: FastAPI + Pydantic v2)"]

    subgraph NeuroSymbolicPipeline["Neuro-Symbolic Verification Loop"]
        Translate["1. LLM Semantic Compiler\n(NL -> Strict ConstraintIR JSON)"]
        Validate["2. Pydantic v2 Schema Guard\n(Self-Heal Retry on Invalid IR)"]
        CPSAT["3. Google OR-Tools CP-SAT\n(Exact Integer/Boolean Solver\n+ Assumption Literals)"]
        Conflict["4. Infeasibility Core Explainer\n(Sufficient Assumptions -> NL Trade-offs)"]
    end

    API --> Translate --> Validate --> CPSAT
    Translate <-->|"Structured JSON Output"| LLM["Free LLM Pool\n(Groq / Gemini Flash / CordonRelay)"]
    CPSAT -->|"OPTIMAL / FEASIBLE"| Web
    CPSAT -->|"INFEASIBLE + Conflict Core"| Conflict --> Web
    API <-->|"Templates, Rules & Solutions"| Neon[("Neon Free Postgres")]
```

---

## Measured 30-Scenario Benchmark Results (`benchmarks/eval_suite.py`)

Evaluated across **15 Freight & Fleet Dispatch** and **15 Clinic & Nurse Rostering** scenarios (22 feasible optimization instances + 8 intentionally infeasible conflict instances):

| Metric | Naive Greedy Baseline | CadenceSAT (OR-Tools CP-SAT) |
| --- | --- | --- |
| Feasible Scenarios Solved | 0/22 | 22/22 |
| Hard-Constraint Violation Rate | 100.0% | 0.0% |
| Exact Infeasibility Conflict Core (8 tests) | 0.0% (no diagnostics) | 100.0% (8/8) |
| Mean Solve Latency | — | 53.7 ms |
| P95 Solve Latency | — | 91.0 ms |

---

## Core Engineering Invariants

1. **Strict Neuro-Symbolic Separation:** LLMs only translate natural language into `ConstraintRule` JSON (`AVAILABILITY`, `MAX_TASKS`, `REQUIRE_ASSIGNMENT`, `FORBID_ASSIGNMENT`, `NO_BACK_TO_BACK`) with up to 2 self-healing Pydantic retries, plus a deterministic offline fallback parser.
2. **Assumption-Backed Infeasibility:** Every hard user constraint is gated by an assumption literal (`only_enforce_if(lit)` + `add_assumptions([lit])`) using a two-tier diagnostic strategy so `INFEASIBLE` outcomes isolate exact conflicting rules via `sufficient_assumptions_for_infeasibility()`.
3. **Independent Post-Solve Verification:** Every `OPTIMAL` or `FEASIBLE` schedule passes a pure-Python `verify_solution()` check (zero OR-Tools imports) before returning HTTP `200`.
4. **Render Free 512 MB RAM Guardrail:** Requests cap at `<= 100` resources, `<= 200` tasks, `<= 200` rules, `max_time_in_seconds <= 5.0`, `num_workers <= 2`, and a single Uvicorn worker (`apps/api/Dockerfile`).

---

## Local Quickstart

### Backend (`apps/api` — Python 3.12 + `uv`)

```bash
cd apps/api
uv sync --python 3.12 --all-groups
uv run uvicorn cadence_sat.main:app --reload --port 8000
```

Run checks & 30-scenario benchmark:

```bash
cd apps/api
uv run ruff check src tests
uv run python -m mypy --strict src
uv run python -m pytest -v
cd ../..
uv run --project apps/api python benchmarks/eval_suite.py
```

### Frontend (`apps/web` — React + Vite + TypeScript + Tailwind)

```bash
pnpm install
pnpm --filter web dev
```

Production check:

```bash
pnpm --filter web exec tsc --noEmit
pnpm --filter web build
```

---

## API Endpoints (`/api/v1`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Liveness and OR-Tools CP-SAT readiness probe |
| `GET` | `/api/v1/templates` | Returns seeded `freight_weekly` and `clinic_icu` datasets |
| `POST` | `/api/v1/translate` | Compiles natural language rules into validated `ConstraintIR` |
| `POST` | `/api/v1/solve` | Solves via CP-SAT, verifies 0 hard violations, returns assignments or conflict core |
| `GET` | `/api/v1/schedules` | Lists recent solver runs (Neon Postgres or in-memory fallback) |

---

## Zero-Cost Deployment Notes

- **API ([render.yaml](render.yaml) & [apps/api/Dockerfile](apps/api/Dockerfile)):** 1-click Render Free Docker deployment (`PORT=8000`, `SOLVER_MAX_TIME_SECONDS=5.0`, `SOLVER_NUM_WORKERS=2`, see [apps/api/.env.example](apps/api/.env.example)).
- **Database ([migrations/0001_init.sql](migrations/0001_init.sql)):** Apply DDL to Neon Free Postgres; leave `NEON_DATABASE_URL` blank locally for automatic in-memory fallback.
- **Web (`apps/web`):** Deploy to Cloudflare Pages (`pnpm --filter web build`, output `apps/web/dist`, see [apps/web/.env.example](apps/web/.env.example) for `VITE_API_BASE_URL`). Supports one-click **CSV** and **iCal (`.ics`)** schedule exports directly from the Gantt view.
- See [docs/TRADEOFFS.md](docs/TRADEOFFS.md) for RAM tuning and two-phase assumption architecture details.
