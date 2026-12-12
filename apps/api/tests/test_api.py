"""End-to-end FastAPI endpoint integration tests."""

from fastapi.testclient import TestClient

from cadence_sat.main import create_app


def test_health_and_templates_endpoints() -> None:
    with TestClient(create_app()) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"
        assert health.json()["solver"] == "ortools-cp-sat"

        templates = client.get("/api/v1/templates")
        assert templates.status_code == 200
        data = templates.json()
        assert len(data) == 2
        assert {item["id"] for item in data} == {"freight_weekly", "clinic_icu"}


def test_translate_solve_and_schedules_roundtrip() -> None:
    with TestClient(create_app()) as client:
        templates = client.get("/api/v1/templates").json()
        freight = next(t for t in templates if t["id"] == "freight_weekly")

        # 1. Translate NL rule that causes a conflict with Sam's Mon-Wed availability
        tr = client.post(
            "/api/v1/translate",
            json={
                "natural_language": "Driver Sam must take Fri Hazmat Priority",
                "resources": freight["resources"],
                "tasks": freight["tasks"],
            },
        )
        assert tr.status_code == 200
        tr_body = tr.json()
        assert tr_body["compiler_mode"] == "deterministic_fallback"
        assert len(tr_body["rules"]) == 1

        # 2. Solve baseline (OPTIMAL / FEASIBLE)
        solve_ok = client.post(
            "/api/v1/solve",
            json={
                "scenario_name": freight["title"],
                "domain": freight["domain"],
                "resources": freight["resources"],
                "tasks": freight["tasks"],
                "rules": freight["rules"],
            },
        )
        assert solve_ok.status_code == 200
        ok_body = solve_ok.json()
        assert ok_body["status"] in ("OPTIMAL", "FEASIBLE")
        assert ok_body["verified_zero_violations"] is True
        assert len(ok_body["assignments"]) == len(freight["tasks"])

        # 3. Solve with conflicting rule (INFEASIBLE + conflict core)
        solve_bad = client.post(
            "/api/v1/solve",
            json={
                "scenario_name": f"{freight['title']} Conflict",
                "domain": freight["domain"],
                "resources": freight["resources"],
                "tasks": freight["tasks"],
                "rules": freight["rules"] + tr_body["rules"],
            },
        )
        assert solve_bad.status_code == 200
        bad_body = solve_bad.json()
        assert bad_body["status"] == "INFEASIBLE"
        assert bad_body["verified_zero_violations"] is False
        assert len(bad_body["conflicts"]) >= 1

        # 4. Verify schedules history endpoint recorded both runs
        history = client.get("/api/v1/schedules?limit=10")
        assert history.status_code == 200
        records = history.json()
        assert len(records) == 2
        assert records[0]["status"] == "INFEASIBLE"
        assert records[1]["verified_zero_violations"] is True
