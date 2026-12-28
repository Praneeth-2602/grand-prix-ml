"""Platform API model registry tests: models list, rollback/promote with audit (M3 Task 12)."""

from fastapi.testclient import TestClient

from services.platform_api.main import app


def test_models_endpoint_returns_registry_state():
    """GET /v1/models returns registry versions, stages, metrics."""
    client = TestClient(app)
    resp = client.get("/v1/models")
    assert resp.status_code == 200
    body = resp.json()
    assert "models" in body
    for m in body["models"]:
        assert "version" in m
        assert "stage" in m


def test_rollback_and_promote_are_audited():
    """Rollback and promote return audit_id and record the event."""
    client = TestClient(app)
    resp = client.post("/v1/models/v1.2/rollback")
    assert resp.status_code == 200
    assert resp.json()["action"] == "rollback"
    assert "audit_id" in resp.json()
    resp = client.post("/v1/models/v1.3/promote")
    assert resp.status_code == 200
    assert resp.json()["action"] == "promote"
    assert "audit_id" in resp.json()


def test_audit_endpoint_returns_events():
    """GET /v1/audit returns recorded promotion/rollback events."""
    client = TestClient(app)
    client.post("/v1/models/v1.0/promote")
    resp = client.get("/v1/audit")
    assert resp.status_code == 200
    assert "events" in resp.json()
    assert len(resp.json()["events"]) >= 1
