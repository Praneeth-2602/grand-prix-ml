"""Tests for feature builders (M1).

Tyre age is computed per driver per stint: lap_number - stint_start_lap + 1,
resetting whenever a new stint begins (after a pit stop).
"""

import pandas as pd

from f1_tyre.features.features import compute_tyre_age


def test_compute_tyre_age_resets_at_stint_start():
    df = pd.DataFrame(
        [
            {"driver": "VER", "lap_number": 1, "stint_start_lap": 1},
            {"driver": "VER", "lap_number": 2, "stint_start_lap": 1},
            {"driver": "VER", "lap_number": 10, "stint_start_lap": 1},
            {"driver": "VER", "lap_number": 11, "stint_start_lap": 11},
            {"driver": "VER", "lap_number": 12, "stint_start_lap": 11},
            {"driver": "NOR", "lap_number": 5, "stint_start_lap": 3},
            {"driver": "NOR", "lap_number": 6, "stint_start_lap": 3},
        ]
    )
    result = compute_tyre_age(df)
    assert list(result["tyre_age"]) == [1, 2, 10, 1, 2, 3, 4]
    # Original columns preserved.
    assert list(result.columns) == ["driver", "lap_number", "stint_start_lap", "tyre_age"]
    # No rows added or dropped.
    assert len(result) == len(df)


def test_compute_tyre_age_single_driver_grouping():
    """Tyre age is computed per driver, not across drivers."""
    df = pd.DataFrame(
        [
            {"driver": "VER", "lap_number": 1, "stint_start_lap": 1},
            {"driver": "NOR", "lap_number": 1, "stint_start_lap": 1},
            {"driver": "VER", "lap_number": 2, "stint_start_lap": 1},
            {"driver": "NOR", "lap_number": 2, "stint_start_lap": 1},
        ]
    )
    result = compute_tyre_age(df)
    ver_ages = result[result["driver"] == "VER"]["tyre_age"].tolist()
    nor_ages = result[result["driver"] == "NOR"]["tyre_age"].tolist()
    assert ver_ages == [1, 2]
    assert nor_ages == [1, 2]
