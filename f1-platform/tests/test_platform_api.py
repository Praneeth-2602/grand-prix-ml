"""Platform API tests: health, version, live state endpoints (Task 4)."""

from fastapi.testclient import TestClient

from services.platform_api.main import app


def test_health_endpoint():
    client = TestClient(app)
    resp = client.get("/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_version_endpoint():
    client = TestClient(app)
    resp = client.get("/v1/version")
    assert resp.status_code == 200
    assert "version" in resp.json()
