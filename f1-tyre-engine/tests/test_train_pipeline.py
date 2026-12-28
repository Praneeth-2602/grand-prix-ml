"""Tests for the file-based training pipeline (M5 Task 2).

Deterministic training test: same seed and data version gives the same
metrics (spec section 7). Gate: candidate must beat Baseline B by the
margin on held-out races (spec section 6).

mlflow was removed (unstable, segfault-prone sqlite backend) in favour of
file-based run tracking under ``artifacts_dir/``.
"""

from __future__ import annotations

import json
import os
import tempfile

import numpy as np
import pandas as pd

from f1_tyre.train.pipeline import run_training


def _make_df() -> pd.DataFrame:
    rng = np.random.default_rng(11)
    rows = []
    circuit_base = {"Abu Dhabi": 90.0, "Monaco": 93.0}
    driver_offset = {"VER": 0.0, "NOR": 1.1, "RUS": -0.7, "HAM": 0.4}
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for driver, offset in driver_offset.items():
                for age in range(1, 17):
                    lap_time = (
                        circuit_base[circuit]
                        + 0.12 * age**2
                        + offset
                        + float(rng.normal(0.0, 0.1))
                    )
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
                            "team": "Red Bull" if driver == "VER" else "McLaren",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    return pd.DataFrame(rows)


def _config(tmpdir: str, suffix: str) -> dict:
    return {
        "seed": 7,
        "data_version": "test-v1",
        "gate_margin": 0.15,
        "experiment_name": f"test-exp-{suffix}",
        "model_name": f"test-model-{suffix}",
        "artifacts_dir": tmpdir,
    }


def test_run_training_passes_gate_on_synthetic_data():
    df = _make_df()
    with tempfile.TemporaryDirectory() as tmpdir:
        cfg = _config(tmpdir, "gate")
        result = run_training(df, cfg)
        assert result["verdict"] == "pass"
        metrics = result["metrics"]
        assert metrics["test_mae"] <= metrics["baseline_mae"] * (1 - 0.15)
        assert metrics["test_mae"] > 0 and metrics["test_rmse"] > 0
        assert result["run_id"]
        assert result["model_name"] == "test-model-gate"
        assert result["model_version"]

        # File-based tracking: a run record and a latest model file must exist.
        run_record = os.path.join(tmpdir, "runs", f"{result['run_id']}.json")
        assert os.path.exists(run_record), run_record
        with open(run_record) as f:
            record = json.load(f)
        assert record["status"] == "finished"
        assert record["metrics"]["test_mae"] == metrics["test_mae"]

        latest_model = os.path.join(
            tmpdir, "models", f"{result['model_name']}_latest_mean.txt"
        )
        assert os.path.exists(latest_model), latest_model
        # Lower and upper quantile boosters are registered too (prediction intervals).
        assert os.path.exists(os.path.join(tmpdir, "models", f"{result['model_name']}_latest_lower.txt"))
        assert os.path.exists(os.path.join(tmpdir, "models", f"{result['model_name']}_latest_upper.txt"))
        assert os.path.exists(os.path.join(tmpdir, "models", f"{result['model_name']}_latest.meta.json"))


def test_run_training_deterministic():
    df = _make_df()
    # Independent runs: separate artifacts dirs per run so no shared state can
    # corrupt the second run.
    r1 = None
    r2 = None
    with tempfile.TemporaryDirectory() as tmpdir1, tempfile.TemporaryDirectory() as tmpdir2:
        cfg1 = _config(tmpdir1, "det-1")
        cfg2 = _config(tmpdir2, "det-2")
        r1 = run_training(df, cfg1)
        r2 = run_training(df, cfg2)
    assert r1["verdict"] == r2["verdict"] == "pass"
    for key in ("test_mae", "baseline_mae", "test_rmse"):
        assert r1["metrics"][key] == r2["metrics"][key], key


def test_run_training_fails_gate_when_margin_unreachable():
    df = _make_df()
    with tempfile.TemporaryDirectory() as tmpdir:
        cfg = _config(tmpdir, "fail")
        cfg["gate_margin"] = 1.0
        result = run_training(df, cfg)
    assert result["verdict"] == "fail"


def test_protected_races_evaluated_for_forgetting():
    """§6: a protected set of older races is evaluated to detect forgetting."""
    import numpy as np

    rng = np.random.default_rng(7)
    rows = []
    for year in (2023, 2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for age in range(1, 17):
                lap_time = 90.0 + 0.1 * age**2 + float(rng.normal(0.0, 0.05))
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
                        "team": "R",
                        "driver": "VER",
                        "gap_ahead": 2.0,
                        "in_traffic": False,
                        "track_status": "Green",
                    }
                )
    df = pd.DataFrame(rows)

    with tempfile.TemporaryDirectory() as tmpdir:
        cfg = {
            "seed": 42,
            "data_version": "test-v1",
            "gate_margin": 0.15,
            "model_name": "test-model",
            "artifacts_dir": tmpdir,
            "protected_races": 1,
        }
        result = run_training(df, cfg)
        assert "protected_mae" in result["metrics"]
        assert "protected_rmse" in result["metrics"]
        assert result["metrics"]["protected_mae"] > 0
        assert result["metrics"]["protected_rmse"] > 0


def test_training_estimates_and_stores_fuel_effect():
    """§5/§82: fuel effect estimated from data and stored with the model."""
    import numpy as np

    rng = np.random.default_rng(5)
    rows = []
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for driver, offset in (("VER", 0.0), ("HAM", 0.3)):
                for age in range(1, 17):
                    # laps_remaining independent of tyre_age so the fuel slope
                    # is cleanly identifiable by the OLS.
                    laps_remaining = float(rng.integers(30, 61))
                    lap_time = (
                        90.0
                        + 0.1 * age**2
                        + 0.05 * laps_remaining
                        + offset
                        + float(rng.normal(0.0, 0.02))
                    )
                    rows.append(
                        {
                            "lap_time": lap_time,
                            "tyre_age": age,
                            "laps_remaining": laps_remaining,
                            "compound": "SOFT",
                            "lap_number": age,
                            "track_temp": 35.0,
                            "air_temp": 25.0,
                            "humidity": 40.0,
                            "circuit": circuit,
                            "year": year,
                            "team": "R",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    df = pd.DataFrame(rows)

    with tempfile.TemporaryDirectory() as tmpdir:
        cfg = {
            "seed": 7,
            "data_version": "fuel-test",
            "gate_margin": 0.15,
            "model_name": "fuel-model",
            "artifacts_dir": tmpdir,
        }
        result = run_training(df, cfg)
        assert "fuel_effect_per_lap" in result["metrics"]
        effect = result["metrics"]["fuel_effect_per_lap"]
        # Fuel burn makes cars faster: positive coefficient on laps_remaining,
        # recovering the true 0.05 s/lap slope used to generate the data.
        assert effect > 0.01, effect
        assert abs(effect - 0.05) < 0.04, effect

        # Persisted with the model and readable back via the file registry.
        from f1_tyre.serve import load_tyre_model

        loaded = load_tyre_model(
            artifacts_dir=tmpdir, model_name="fuel-model", stage="production"
        )
        assert loaded is not None
        assert abs(loaded.fuel_effect_per_lap - 0.05) < 0.04, loaded.fuel_effect_per_lap
