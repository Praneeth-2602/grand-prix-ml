"""HTTP API endpoint tests for the serve layer (M6).

Uses a fitted in-process TyreModel so the endpoints can be exercised without
a network or a persisted registry artifact.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from f1_tyre.api_types import LapContext
from f1_tyre.model import TyreModel
from f1_tyre.models.lightgbm import LightGBMModel
from f1_tyre.serve import create_app


def _make_df():
    import numpy as np
    import pandas as pd

    rng = np.random.default_rng(11)
    rows = []
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for driver, offset in (("VER", 0.0), ("NOR", 0.5)):
                for age in range(1, 17):
                    lap_time = 90.0 + 0.1 * age**2 + offset + float(rng.normal(0.0, 0.05))
                    rows.append(
                        {
                            "lap_time": lap_time,
                            "tyre_age": age,
                            "compound": "SOFT",
                            "lap_number": age,
                            "laps_remaining": 60 - age,
                            "track_temp": 35.0,
                            "air_temp": 25.0,
                            "humidity": 40.0,
                            "circuit": circuit,
                            "year": year,
                            "team": "Red Bull",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    return pd.DataFrame(rows)


def _app():
    model = LightGBMModel()
    model.fit(_make_df(), seed=7)
    tyre_model = TyreModel.from_lightgbm(model)
    return create_app(model=tyre_model, model_name="test-model", version="0.1.0")


def _lap_payload(tyre_age=10, compound="SOFT"):
    return {
        "context": {
            "circuit": "Abu Dhabi",
            "year": 2025,
            "driver": "VER",
            "team": "Red Bull",
            "track_temp": 35.0,
            "air_temp": 25.0,
            "humidity": 40.0,
            "laps_remaining": 50,
            "gap_ahead": 2.0,
            "in_traffic": False,
            "track_status": "Green",
        },
        "tyre_age": tyre_age,
        "compound": compound,
    }


def test_predict_lap_returns_prediction_with_model_version():
    client = TestClient(_app())
    resp = client.post("/v1/predict/lap", json=_lap_payload())
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["mean"] > 0
    assert data["lower"] <= data["mean"] <= data["upper"]
    assert data["model_version"] == "0.1.0"


def test_predict_curve_returns_bracketed_intervals():
    client = TestClient(_app())
    resp = client.post(
        "/v1/predict/curve",
        json={
            "context": _lap_payload()["context"],
            "compound": "SOFT",
            "ages": [1, 5, 10, 15, 20],
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["compound"] == "SOFT"
    assert data["ages"] == [1, 5, 10, 15, 20]
    assert len(data["mean"]) == len(data["lower"]) == len(data["upper"]) == 5
    assert all(
        data["lower"][i] <= data["mean"][i] <= data["upper"][i]
        for i in range(len(data["ages"]))
    )
    assert data["model_version"] == "0.1.0"


def test_predict_batch_returns_one_prediction_per_item():
    client = TestClient(_app())
    resp = client.post(
        "/v1/predict/batch",
        json={"items": [_lap_payload(age, "SOFT") for age in (1, 10, 20)]},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert len(data["predictions"]) == 3
    assert all(p["model_version"] == "0.1.0" for p in data["predictions"])


def test_model_info_and_version_include_model_version():
    client = TestClient(_app())
    info = client.get("/v1/model/info").json()
    version = client.get("/v1/version").json()
    assert info["model_version"] == "0.1.0"
    assert version["model_version"] == "0.1.0"
    assert version["version"] == "0.1.0"


def test_health_is_ok():
    client = TestClient(_app())
    resp = client.get("/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
