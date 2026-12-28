"""Tests for fuel-effect estimation from data (§5, §82).

The fuel effect (seconds per lap improvement as fuel burns off) is estimated
from lap-time vs laps_remaining data via regression, controlling for tyre_age.
"""

import pandas as pd

from f1_tyre.features.fuel import estimate_fuel_effect


def test_fuel_effect_estimated_from_data():
    df = pd.DataFrame(
        {
            "lap_time": [90.0, 89.7, 89.4, 89.1, 88.8],
            "tyre_age": [1, 2, 3, 4, 5],
            "laps_remaining": [50, 49, 48, 47, 46],
            "compound": ["SOFT"] * 5,
            "circuit": ["Abu Dhabi"] * 5,
        }
    )
    effect = estimate_fuel_effect(df)
    assert isinstance(effect, float)
    assert effect > 0  # cars get faster as fuel burns off
