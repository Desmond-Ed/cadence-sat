"""Tests for NL -> ConstraintIR translator (deterministic fallback + mocked LLM retries)."""

import json

import httpx
import pytest

from cadence_sat.fixtures.templates import build_clinic_icu_template, build_freight_weekly_template
from cadence_sat.llm.translator import RuleTranslator, deterministic_parse_rules
from cadence_sat.schemas.ir import (
    AssignPairRule,
    AvailabilityRule,
    MaxTasksRule,
    NoBackToBackRule,
    TranslateRequest,
)


def test_deterministic_parser_freight_multi_clause() -> None:
    tpl = build_freight_weekly_template()
    req = TranslateRequest(
        natural_language=(
            "Driver Sam can only work Mon-Wed; "
            "Prefer Driver Ava works at most 2 routes; "
            "Driver Elena must take Mon Port Hazmat; "
            "All drivers require at least 1 day rest between routes"
        ),
        resources=tpl.resources,
        tasks=tpl.tasks,
    )
    resp = deterministic_parse_rules(req)
    assert resp.compiler_mode == "deterministic_fallback"
    assert len(resp.rules) == 4
    assert isinstance(resp.rules[0], AvailabilityRule)
    assert resp.rules[0].resource_id == "d1"
    assert resp.rules[0].allowed_slots == [0, 1, 2]

    assert isinstance(resp.rules[1], MaxTasksRule)
    assert resp.rules[1].resource_id == "d4"
    assert resp.rules[1].max_tasks == 2
    assert resp.rules[1].hard is False

    assert isinstance(resp.rules[2], AssignPairRule)
    assert resp.rules[2].kind == "REQUIRE_ASSIGNMENT"
    assert resp.rules[2].resource_id == "d2"
    assert resp.rules[2].task_id == "r-mon-haz"

    assert isinstance(resp.rules[3], NoBackToBackRule)
    assert resp.rules[3].resource_id == "*"


def test_deterministic_parser_clinic_and_unmatched_warning() -> None:
    tpl = build_clinic_icu_template()
    req = TranslateRequest(
        natural_language=(
            "Dr. Nora Patel must take Mon Night ICU; "
            "Ethan Kim RN cannot work Mon Night ICU; "
            "Truck 99 is in maintenance Tue"
        ),
        resources=tpl.resources,
        tasks=tpl.tasks,
    )
    resp = deterministic_parse_rules(req)
    assert len(resp.rules) == 2
    assert isinstance(resp.rules[0], AssignPairRule)
    assert resp.rules[0].kind == "REQUIRE_ASSIGNMENT"
    assert resp.rules[0].resource_id == "c1"
    assert resp.rules[0].task_id == "s-mon-night"

    assert isinstance(resp.rules[1], AssignPairRule)
    assert resp.rules[1].kind == "FORBID_ASSIGNMENT"
    assert resp.rules[1].resource_id == "c7"

    assert len(resp.warnings) == 1
    assert "Truck 99" in resp.warnings[0]


@pytest.mark.asyncio
async def test_llm_self_healing_pydantic_retry() -> None:
    tpl = build_freight_weekly_template()
    attempt_counter = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        attempt_counter["count"] += 1
        step = attempt_counter["count"]
        if step == 1:
            # Attempt 1: malformed JSON
            content = "{not valid json"
        elif step == 2:
            # Attempt 2: valid JSON, but invalid resource_id reference -> fails referential check
            content = json.dumps(
                {
                    "rules": [
                        {
                            "rule_id": "llm-1",
                            "kind": "MAX_TASKS",
                            "resource_id": "nonexistent-driver",
                            "max_tasks": 2,
                            "hard": True,
                        }
                    ],
                    "warnings": [],
                }
            )
        else:
            # Attempt 3: valid ConstraintIR
            content = json.dumps(
                {
                    "rules": [
                        {
                            "rule_id": "llm-1",
                            "kind": "MAX_TASKS",
                            "resource_id": "d1",
                            "max_tasks": 2,
                            "hard": True,
                            "weight": 10,
                            "source_text": "Driver Sam max 2 routes",
                        }
                    ],
                    "warnings": [],
                }
            )
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": content}}]},
        )

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        translator = RuleTranslator(
            base_url="https://mock.llm/v1",
            api_key="test-key",
            model="test-model",
            http_client=client,
            max_retries=2,
        )
        resp = await translator.translate(
            TranslateRequest(
                natural_language="Driver Sam max 2 routes",
                resources=tpl.resources,
                tasks=tpl.tasks,
            )
        )

    assert attempt_counter["count"] == 3
    assert resp.compiler_mode == "llm"
    assert resp.retries_used == 2
    assert len(resp.rules) == 1
    assert isinstance(resp.rules[0], MaxTasksRule)
    assert resp.rules[0].resource_id == "d1"


@pytest.mark.asyncio
async def test_strips_config_whitespace_and_surfaces_http_status_body() -> None:
    tpl = build_freight_weekly_template()
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            404,
            json={"error": {"message": "Model not found", "code": "model_not_found"}},
        )

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        translator = RuleTranslator(
            base_url="  https://mock.llm/v1/\n",
            api_key="  test-key \n",
            model=" llama-3.1-8b-instant\n",
            http_client=client,
        )
        resp = await translator.translate(
            TranslateRequest(
                natural_language="ideally keep Driver Elena to 2 routes max",
                resources=tpl.resources,
                tasks=tpl.tasks,
            )
        )

    assert captured["url"] == "https://mock.llm/v1/chat/completions"
    assert captured["auth"] == "Bearer test-key"
    assert isinstance(captured["body"], dict)
    assert captured["body"]["model"] == "llama-3.1-8b-instant"

    assert resp.compiler_mode == "deterministic_fallback"
    assert any("HTTP 404" in w and "model_not_found" in w for w in resp.warnings)
    assert len(resp.rules) == 1
    assert isinstance(resp.rules[0], MaxTasksRule)
    assert resp.rules[0].resource_id == "d2"
    assert resp.rules[0].max_tasks == 2
    assert resp.rules[0].hard is False
