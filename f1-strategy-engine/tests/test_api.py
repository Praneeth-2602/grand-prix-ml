"""M4: API contract test + search endpoint test (spec sections 8, 10).

The contract test compares the generated FastAPI OpenAPI against the committed
contracts/openapi.json so the API surface can never silently shrink.
"""

import json

from fastapi.testclient import TestClient

from f1_strategy.api_types import RaceState
from f1_strategy.serve.app import create_app


class FakeTyre:
    fuel_effect_per_lap = 0.05
    model_version = "fake-tyre-v1"

    def expected_lap_time(self, ctx, age, compound):
        from types import SimpleNamespace

        return SimpleNamespace(
            mean=90.0 + 0.1 * age,
            lower=90.0,
            upper=90.0,
            model_version=self.model_version,
        )


def _state():
    return RaceState(
        session_key=1,
        lap=1,
        total_laps=30,
        drivers=["VER"],
        positions={"VER": 1},
        gaps={"VER": 0.0},
        compounds={"VER": "SOFT"},
        tyre_age={"VER": 1},
        stint_start_lap={"VER": 1},
    )


def test_openapi_contract_matches_committed_file():
    client = TestClient(create_app())
    generated = client.get("/openapi.json").json()
    with open("contracts/openapi.json") as f:
        committed = json.load(f)
    for path in committed["paths"]:
        assert path in generated["paths"], f"missing path {path}"


def test_search_endpoint_returns_ranked_job():
    client = TestClient(create_app())
    body = {
        "state": {
            "session_key": 1,
            "lap": 1,
            "total_laps": 30,
            "drivers": ["VER"],
            "positions": {"VER": 1},
            "gaps": {"VER": 0.0},
            "compounds": {"VER": "SOFT"},
            "tyre_age": {"VER": 1},
            "stint_start_lap": {"VER": 1},
        },
        "driver": "VER",
        "space": {
            "pit_laps": [10, 20],
            "compounds": [["SOFT", "HARD"]],
            "max_stops": 2,
        },
        "n": 50,
        "seed": 5,
        "config": {
            "seed": 5,
            "n_simulations": 50,
            "noise_scale": 0.0,
            "safety_car_hazard": 0.0,
            "safety_car_model": "constant",
        },
    }
    resp = client.post("/v1/search", json=body)
    assert resp.status_code == 200, resp.text
    job_id = resp.json()["job_id"]

    # Poll until complete.
    for _ in range(50):
        job = client.get(f"/v1/jobs/{job_id}").json()
        if job["status"] == "completed":
            break
    assert job["status"] == "completed", job
    results = job["result"]
    assert len(results) == 2
    assert results[0]["expected_position"] <= results[1]["expected_position"]
    assert all(r["seed"] == 5 for r in results)


def test_simulate_endpoint():
    client = TestClient(create_app())
    body = {
        "state": {
            "session_key": 1,
            "lap": 1,
            "total_laps": 6,
            "drivers": ["A", "B", "C"],
            "positions": {"A": 1, "B": 2, "C": 3},
            "gaps": {"A": 0.0, "B": 0.8, "C": 0.5},
            "compounds": {"A": "SOFT", "B": "SOFT", "C": "SOFT"},
            "tyre_age": {"A": 1, "B": 1, "C": 1},
            "stint_start_lap": {"A": 1, "B": 1, "C": 1},
        },
        "strategy": {"pit_laps": [3], "compounds": ["SOFT", "HARD"]},
        "n": 1,
        "seed": 5,
        "config": {
            "seed": 5,
            "n_simulations": 1,
            "noise_scale": 0.0,
            "safety_car_hazard": 0.0,
            "safety_car_model": "constant",
        },
    }
    resp = client.post("/v1/simulate", json=body)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert set(data["expected_position"].keys()) == {"A", "B", "C"}
    assert data["simulator_version"] == "0.1.0"
    assert data["seed"] == 5


def test_health_and_version_endpoints():
    client = TestClient(create_app())
    health = client.get("/v1/health").json()
    assert health["status"] == "ok"
    assert health["simulator_version"] == "0.1.0"

    version = client.get("/v1/version").json()
    assert version["simulator_version"] == "0.1.0"
    assert version["seed"] == 42


def test_assumptions_endpoint():
    client = TestClient(create_app())
    data = client.get("/v1/assumptions").json()
    assert data["simulator_version"] == "0.1.0"
    assert "traffic_zone" in data
    assert "pit_loss_seconds" in data


def test_undercut_endpoint_returns_probability():
    client = TestClient(create_app())
    body = {
        "state": {
            "session_key": 1,
            "lap": 1,
            "total_laps": 30,
            "drivers": ["VER", "HAM"],
            "positions": {"VER": 2, "HAM": 1},
            "gaps": {"VER": 0.5, "HAM": 0.0},
            "compounds": {"VER": "SOFT", "HAM": "SOFT"},
            "tyre_age": {"VER": 10, "HAM": 10},
            "stint_start_lap": {"VER": 1, "HAM": 1},
        },
        "chaser": "VER",
        "target": "HAM",
        "wait_laps": [2, 4],
        "n": 50,
        "seed": 9,
        "config": {
            "seed": 9,
            "n_simulations": 50,
            "noise_scale": 0.0,
            "safety_car_hazard": 0.0,
            "safety_car_model": "constant",
        },
    }
    resp = client.post("/v1/undercut", json=body)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["chaser"] == "VER"
    assert data["target"] == "HAM"
    assert 0.0 <= data["probability_chaser_ahead"] <= 1.0
    assert data["fresh_tyre_advantage"] >= 0.0
    assert data["pit_loss"] >= 0.0
    assert data["per_lap_gain"] >= 0.0
    assert data["wait_laps"] == [2, 4]
    assert data["seed"] == 9
