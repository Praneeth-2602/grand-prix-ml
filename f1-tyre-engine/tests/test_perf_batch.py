"""Performance test for batch prediction (M6).

Target: batch prediction throughput of at least 100,000 predictions per
second in-process (spec section 10 / acceptance criteria).
"""

from __future__ import annotations

import time

from f1_tyre.api_types import LapContext
from f1_tyre.model import TyreModel
from f1_tyre.models.lightgbm import LightGBMModel


def _make_df():
    import numpy as np
    import pandas as pd

    rng = np.random.default_rng(3)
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
                            "team": "R",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    return pd.DataFrame(rows)


def test_batch_prediction_throughput_meets_target():
    model = LightGBMModel()
    model.fit(_make_df(), seed=7)
    tyre_model = TyreModel.from_lightgbm(model)
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    batch = [(ctx, age, "SOFT") for age in range(1, 100_001)]

    t0 = time.perf_counter()
    predictions = tyre_model.expected_lap_times(batch)
    elapsed = time.perf_counter() - t0

    assert len(predictions) == 100_000
    throughput = len(predictions) / elapsed
    assert throughput >= 100_000, f"throughput {throughput:.0f} preds/sec below target"
