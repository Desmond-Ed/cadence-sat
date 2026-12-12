"""OR-Tools CP-SAT compiler, solver engine, and independent solution verifier."""

from cadence_sat.solver.engine import solve_schedule
from cadence_sat.solver.verifier import compute_soft_penalty, verify_solution

__all__ = ["compute_soft_penalty", "solve_schedule", "verify_solution"]
