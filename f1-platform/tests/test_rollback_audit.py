"""Rollback and audit trail tests: restore previous version, audit every action (M6 Task 19)."""

from fastapi.testclient import TestClient

from services.platform_api.main import app


def test_rollback_restores_previous_production():
    """Rolling back v1.1 restores v1.0 as Production."""
    client = TestClient(app)
    client.post("/v1/models/v1.0/promote")
    client.post("/v1/models/v1.1/promote")
    resp = client.post("/v1/models/v1.1/rollback")
    assert resp.status_code == 200
    resp = client.get("/v1/models")
    active = [m for m in resp.json()["models"] if m["stage"] == "Production"]
    assert any(m["version"] == "v1.0" for m in active)


def test_audit_trail_records_promotion():
    """Every promotion is recorded in the audit trail with an audit_id."""
    client = TestClient(app)
    resp = client.post("/v1/models/v1.0/promote")
    assert resp.status_code == 200
    assert "audit_id" in resp.json()
    resp = client.get("/v1/audit")
    assert resp.status_code == 200
    assert "events" in resp.json()
    assert len(resp.json()["events"]) >= 1
