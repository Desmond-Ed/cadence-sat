# CadenceSAT — Complete Master Specification (v1.0)

**Project:** CadenceSAT (`cadence-sat`) — Open-Source Neuro-Symbolic Constraint Scheduler ("Natural Language -> Exact Solver")

**Core Engine:** Python 3.12 + FastAPI + Pydantic v2 + Google OR-Tools CP-SAT (`ortools>=9.15`)

**Budget:** $0 / No Credit Card Required (Cloudflare Pages, Render Free, Neon Free Postgres, Groq / Google AI Studio / CordonRelay, GitHub Actions)

## 1. Non-Negotiable Engineering Invariants
1. **Strict Neuro-Symbolic Separation:** LLMs ONLY compile natural language into validated `ConstraintIR` JSON (and translate solver conflict cores back into plain English). NEVER ask an LLM to generate or edit schedule assignments directly.
2. **Render Free 512 MB RAM Guardrail:** Every CP-SAT solve MUST enforce `solver.parameters.max_time_in_seconds <= 5.0` and `solver.parameters.num_workers = 2`, cap problem size (<= 100 resources, <= 200 tasks/slots, <= 200 rules), and release solver memory cleanly.
3. **Assumption-Backed Infeasibility:** Every hard user rule compiled into CP-SAT MUST be gated by an assumption literal (`OnlyEnforceIf(lit)` + `model.add_assumptions(lit)`) so `INFEASIBLE` outcomes always return an exact minimal conflict core via `solver.sufficient_assumptions_for_infeasibility()`.
4. **Independent Post-Solve Verification:** Every `OPTIMAL` or `FEASIBLE` schedule MUST pass an independent pure-Python `verify_solution()` checker asserting **0 hard-constraint violations** before returning HTTP `200`.
5. **Zero Paid API Dependency in CI:** All unit tests and the 30-scenario benchmark suite must run deterministically offline using golden IR fixtures and a mock/rule-based LLM adapter.
