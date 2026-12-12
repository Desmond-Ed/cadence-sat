"""FastAPI v1 endpoints for CadenceSAT."""

from fastapi import APIRouter, Query, Request

from cadence_sat import __version__
from cadence_sat.config import get_settings
from cadence_sat.db.repo import ScheduleRepository
from cadence_sat.fixtures.templates import get_templates
from cadence_sat.llm.translator import RuleTranslator
from cadence_sat.schemas.ir import (
    ScenarioTemplate,
    ScheduleRecord,
    SolveRequest,
    SolveResponse,
    TranslateRequest,
    TranslateResponse,
)
from cadence_sat.solver.engine import solve_schedule

router = APIRouter(prefix="/api/v1", tags=["cadence-sat"])


@router.get("/health")
async def health() -> dict[str, str]:
    """Liveness and solver readiness probe."""
    return {"status": "ok", "solver": "ortools-cp-sat", "version": __version__}


@router.get("/templates", response_model=list[ScenarioTemplate])
async def list_templates() -> list[ScenarioTemplate]:
    """Return seeded Freight Dispatch and Clinic Nurse Rostering templates."""
    return get_templates()


@router.post("/translate", response_model=TranslateResponse)
async def translate_rules(payload: TranslateRequest, request: Request) -> TranslateResponse:
    """Compile natural-language rules into validated ConstraintIR JSON."""
    translator: RuleTranslator = request.app.state.translator
    return await translator.translate(payload)


@router.post("/solve", response_model=SolveResponse)
async def solve(payload: SolveRequest, request: Request) -> SolveResponse:
    """Solve a scheduling instance via OR-Tools CP-SAT and verify 0 hard violations."""
    settings = get_settings()
    response = solve_schedule(
        payload,
        max_time_cap=settings.solver_max_time_seconds,
        num_workers=settings.solver_num_workers,
    )
    repo: ScheduleRepository = request.app.state.repo
    await repo.save_schedule(payload, response)
    return response


@router.get("/schedules", response_model=list[ScheduleRecord])
async def list_schedules(
    request: Request,
    limit: int = Query(default=20, ge=1, le=100),
) -> list[ScheduleRecord]:
    """List recently solved schedules."""
    repo: ScheduleRepository = request.app.state.repo
    return await repo.list_schedules(limit=limit)
