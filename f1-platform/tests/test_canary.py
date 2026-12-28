"""Canary deployment tests: traffic routing and metric-gated promotion (M6 Task 18)."""

from fastapi.testclient import TestClient

from services.platform_api.main import app


def test_canary_routes_share_of_traffic():
    """POST /v1/models/{version}/canary sets the canary share."""
    client = TestClient(app)
    resp = client.post("/v1/models/candidate-v1/canary", json={"share": 0.1})
    assert resp.status_code == 200
    assert resp.json()["canary_share"] == 0.1


def test_canary_promotion_requires_metrics():
    """Canary promotion fails with 400 when no canary metrics exist yet."""
    client = TestClient(app)
    resp = client.post("/v1/models/candidate-v1/canary/promote")
    assert resp.status_code == 400
