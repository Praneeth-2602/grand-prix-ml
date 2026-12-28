"""Shared fixtures for M6 tests."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from f1_tyre.model import TyreModel
from f1_tyre.models.lightgbm import LightGBMModel


def _make_df() -> pd.DataFrame:
    rng = np.random.default_rng(3)
    rows = []
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco"):
            for driver, offset in (("VER", 0.0), ("NOR", 0.5), ("RUS", -0.4)):
                for age in range(1, 17):
                    lap_time = (
                        90.0
                        + 0.1 * age**2
                        + offset
                        + float(rng.normal(0.0, 0.05))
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


@pytest.fixture(scope="session")
def lightgbm_model() -> LightGBMModel:
    df = _make_df()
    model = LightGBMModel()
    model.fit(df, seed=7)
    return model


@pytest.fixture(scope="session")
def tyre_model(lightgbm_model: LightGBMModel) -> TyreModel:
    return TyreModel.from_lightgbm(lightgbm_model)
