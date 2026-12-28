"""Tests for staging stage in file-based model registry (§3.2, §7).

A model logged to the file-based registry must be loadable both as
"production" (the _latest_ copies) and as "staging" (the _staging_ copies).
"""

from __future__ import annotations

import pandas as pd

from f1_tyre.models.lightgbm import LightGBMModel
from f1_tyre.serve import load_tyre_model
from f1_tyre.train.tracking import RunTracker


def _make_df():
    import numpy as np

    rng = np.random.default_rng(7)
    rows = []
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
                "circuit": "Abu Dhabi",
                "year": 2025,
                "team": "R",
                "driver": "VER",
                "gap_ahead": 2.0,
                "in_traffic": False,
                "track_status": "Green",
            }
        )
    return pd.DataFrame(rows)


def test_load_tyre_model_staging_stage(tmp_path):
    model = LightGBMModel()
    model.fit(_make_df(), seed=7)

    tracker = RunTracker(artifacts_dir=str(tmp_path))
    run_id = tracker.start_run({})
    tracker.log_model(run_id, model, "test-model")
    tracker.log_model_staging(run_id, model, "test-model")
    tracker.finish_run(run_id)

    loaded = load_tyre_model(
        artifacts_dir=str(tmp_path), model_name="test-model", stage="staging"
    )
    assert loaded is not None
    assert loaded.fuel_effect_per_lap == 0.0
