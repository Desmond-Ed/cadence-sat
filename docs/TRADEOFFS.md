# Architecture Trade-Offs & Render Free 512 MB RAM Tuning

## 1. Strict Neuro-Symbolic Separation (`NL -> ConstraintIR -> CP-SAT`)
- **Choice:** LLMs never output schedule assignments; they compile natural language into a typed Pydantic v2 discriminated union (`ConstraintRule`), validated with up to 2 self-healing retries before touching the solver.
- **Trade-off:** Adds a small translation hop (~150–400 ms when using Groq/Gemini Flash; <2 ms in deterministic offline fallback) in exchange for **0% hard-constraint violations** verified by an independent pure-Python checker.

## 2. Two-Phase Assumption Core Extraction with Soft Preferences
- **Choice:** Hard rules and structural invariants (`BASE_COVERAGE`, `BASE_SKILL`, `BASE_AVAILABILITY`, `BASE_NO_DOUBLE_BOOK`) are reified with OR-Tools CP-SAT assumption literals (`OnlyEnforceIf(lit)` + `model.add_assumptions(lit)`). When soft preferences (`hard=False`) are present, Phase 1 optimizes the weighted soft penalty; if `INFEASIBLE`, Phase 2 runs a satisfaction-only diagnostic pass with `num_workers=1` to invoke `solver.sufficient_assumptions_for_infeasibility()`.
- **Trade-off:** A second compile/solve happens only on `INFEASIBLE` requests that also carry soft preferences, keeping normal optimal solves single-pass while guaranteeing exact minimal conflict cores in every infeasible scenario.

## 3. Render Free 512 MB RAM & Free-Tier Guardrails
- **Problem Size Caps:** `SolveRequest` hard-caps requests at `<= 100` resources, `<= 200` tasks, and `<= 200` rules, keeping the binary decision matrix $x_{r,t}$ bounded to $\le 20,000$ variables.
- **Solver Thread & Time Caps:** `max_time_in_seconds <= 5.0` and `num_workers <= 2` avoid thread-pool memory inflation in OR-Tools, and `engine.py` explicitly releases solver/model objects and calls `gc.collect()` after every solve.
- **Single Uvicorn Worker:** `apps/api/Dockerfile` runs `--workers 1` with FastAPI async endpoints so total resident memory stays well under Render Free's 512 MB ceiling.

## 4. Zero-Cost Persistence & Offline CI Determinism
- **Database Fallback:** `NEON_DATABASE_URL` selects async `psycopg` against Neon Free Postgres (`migrations/0001_init.sql`). When unset (local dev or CI), `InMemoryScheduleRepository` provides identical semantics without needing a running database.
- **Offline CI:** When `LLM_API_KEY` is blank, `RuleTranslator` uses `deterministic_parse_rules` so CI and `benchmarks/eval_suite.py` run with zero network dependencies and zero paid API calls.
