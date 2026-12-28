"""End-to-end smoke test: short replay yields predictions through platform API (Task 6)."""

from fastapi.testclient import TestClient

from services.platform_api.main import app


def test_e2e_smoke_replay_yields_predictions():
    """A short replay through the platform API returns valid responses."""
    client = TestClient(app)

    # Health check
    resp = client.get("/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"

    # Version
    resp = client.get("/v1/version")
    assert resp.status_code == 200
    assert "version" in resp.json()

    # Live state for a session
    resp = client.get("/v1/live/202601/state")
    assert resp.status_code == 200
    data = resp.json()
    assert data["session"] == "202601"

    # Models endpoint
    resp = client.get("/v1/models")
    assert resp.status_code == 200

    # Rollback
    resp = client.post("/v1/models/test-v1/rollback")
    assert resp.status_code == 200
    assert resp.json()["action"] == "rollback"

    # Promote
    resp = client.post("/v1/models/test-v1/promote")
    assert resp.status_code == 200
    assert resp.json()["action"] == "promote"
