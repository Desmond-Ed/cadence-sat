"""FastAPI application entrypoint with CORS and dependency lifespan wiring."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from cadence_sat import __version__
from cadence_sat.api.routes import router as v1_router
from cadence_sat.config import get_settings
from cadence_sat.db.repo import create_repository
from cadence_sat.llm.translator import RuleTranslator


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Initialize translator and schedule persistence repository."""
    settings = get_settings()
    app.state.repo = create_repository(settings.neon_database_url)
    app.state.translator = RuleTranslator(
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        model=settings.llm_model,
    )
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title="CadenceSAT API",
        description="Neuro-Symbolic Constraint Scheduler powered by Google OR-Tools CP-SAT",
        version=__version__,
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(v1_router)
    return app


app = create_app()
