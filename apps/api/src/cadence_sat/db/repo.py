"""Async Neon Free Postgres repository with clean in-memory test fallback."""

import json
import uuid
from datetime import UTC, datetime
from typing import Protocol

import psycopg
from psycopg.rows import dict_row

from cadence_sat.schemas.ir import ScheduleRecord, SolveRequest, SolveResponse


class ScheduleRepository(Protocol):
    """Persistence contract for solved schedules."""

    async def save_schedule(self, request: SolveRequest, response: SolveResponse) -> ScheduleRecord:
        """Persist a solved schedule and return its summary record."""

    async def list_schedules(self, limit: int = 20) -> list[ScheduleRecord]:
        """Return recent solved schedules ordered newest first."""


class InMemoryScheduleRepository:
    """Thread-safe/async in-memory fallback used when NEON_DATABASE_URL is unset."""

    def __init__(self, max_items: int = 100) -> None:
        self._records: list[ScheduleRecord] = []
        self._max_items = max_items

    async def save_schedule(self, request: SolveRequest, response: SolveResponse) -> ScheduleRecord:
        record = ScheduleRecord(
            id=str(uuid.uuid4()),
            scenario_name=request.scenario_name,
            domain=request.domain,
            status=response.status,
            solve_time_ms=response.solve_time_ms,
            verified_zero_violations=response.verified_zero_violations,
            assignment_count=len(response.assignments),
            conflict_count=len(response.conflicts),
            created_at=datetime.now(tz=UTC),
        )
        self._records.insert(0, record)
        if len(self._records) > self._max_items:
            self._records = self._records[: self._max_items]
        return record

    async def list_schedules(self, limit: int = 20) -> list[ScheduleRecord]:
        return list(self._records[:limit])


class PostgresScheduleRepository:
    """Async psycopg repository targeting Neon Free Postgres."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    async def save_schedule(self, request: SolveRequest, response: SolveResponse) -> ScheduleRecord:
        req_json = json.dumps(request.model_dump(mode="json"))
        resp_json = json.dumps(response.model_dump(mode="json"))
        async with await psycopg.AsyncConnection.connect(self._dsn, row_factory=dict_row) as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO schedules (
                        scenario_name,
                        domain,
                        request_json,
                        response_json,
                        status,
                        solve_time_ms,
                        verified_zero_violations
                    )
                    VALUES (%s, %s, %s::jsonb, %s::jsonb, %s, %s, %s)
                    RETURNING id::text AS id, created_at
                    """,
                    (
                        request.scenario_name,
                        request.domain,
                        req_json,
                        resp_json,
                        response.status,
                        response.solve_time_ms,
                        response.verified_zero_violations,
                    ),
                )
                row = await cur.fetchone()
            await conn.commit()

        assert row is not None
        return ScheduleRecord(
            id=str(row["id"]),
            scenario_name=request.scenario_name,
            domain=request.domain,
            status=response.status,
            solve_time_ms=response.solve_time_ms,
            verified_zero_violations=response.verified_zero_violations,
            assignment_count=len(response.assignments),
            conflict_count=len(response.conflicts),
            created_at=row["created_at"],
        )

    async def list_schedules(self, limit: int = 20) -> list[ScheduleRecord]:
        async with (
            await psycopg.AsyncConnection.connect(self._dsn, row_factory=dict_row) as conn,
            conn.cursor() as cur,
        ):
            await cur.execute(
                """
                SELECT
                    id::text AS id,
                    scenario_name,
                    domain,
                    status,
                    solve_time_ms,
                    verified_zero_violations,
                    jsonb_array_length(COALESCE(response_json->'assignments', '[]'::jsonb))
                        AS assignment_count,
                    jsonb_array_length(COALESCE(response_json->'conflicts', '[]'::jsonb))
                        AS conflict_count,
                    created_at
                FROM schedules
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (limit,),
            )
            rows = await cur.fetchall()

        return [
            ScheduleRecord(
                id=str(row["id"]),
                scenario_name=str(row["scenario_name"]),
                domain=row["domain"],
                status=row["status"],
                solve_time_ms=int(row["solve_time_ms"]),
                verified_zero_violations=bool(row["verified_zero_violations"]),
                assignment_count=int(row["assignment_count"]),
                conflict_count=int(row["conflict_count"]),
                created_at=row["created_at"],
            )
            for row in rows
        ]


def create_repository(neon_database_url: str) -> ScheduleRepository:
    """Return a Postgres repository when NEON_DATABASE_URL is configured, else in-memory."""
    dsn = neon_database_url.strip()
    if dsn:
        return PostgresScheduleRepository(dsn)
    return InMemoryScheduleRepository()
