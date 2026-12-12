# CadenceSAT Workspace Rules

## Hard Engineering Invariants
1. **Strict Neuro-Symbolic Separation:** LLMs ONLY translate natural language into validated `ConstraintIR` JSON (and translate solver conflict cores back into plain English). NEVER ask an LLM to generate or edit schedule assignments directly.
2. **Render Free 512 MB RAM Guardrail:** Every OR-Tools CP-SAT invocation in `apps/api` MUST enforce `solver.parameters.max_time_in_seconds <= 5.0` and `solver.parameters.num_workers = 2`, cap problem size (<= 100 resources, <= 200 tasks/slots per request), and release model objects cleanly.
3. **Assumption-Backed Infeasibility:** Every hard user-defined constraint compiled into CP-SAT MUST be reified with an assumption literal (`OnlyEnforceIf(lit)` + `model.add_assumptions(lit)`) so `INFEASIBLE` results always return an exact minimal conflict core via `sufficient_assumptions_for_infeasibility()`.
4. **Deterministic Verification:** Every solved schedule (`OPTIMAL` or `FEASIBLE`) MUST pass an independent pure-Python post-solve `verify_solution()` checker asserting 0 hard-constraint violations before returning HTTP 200.
5. **Python & TypeScript Strictness:** `apps/api` uses Python 3.12+, Pydantic v2, `ruff`, `mypy --strict`, and `pytest`. `apps/web` uses TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, and zero `any`.
6. **Zero Paid API Dependency in CI:** All unit tests and CI eval benchmarks must run deterministically without live external LLM calls (use golden fixture translations + mock LLM adapter in tests).
