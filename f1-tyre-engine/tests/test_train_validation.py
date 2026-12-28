"""Tests for training-row validation (M5 Task 1).

Validates spec section 4.1 training rows with Pandera before training.
"""

from __future__ import annotations

import pandas as pd
import pandera as pa

from f1_tyre.train.validation import validate_training_df


def _valid_df():
    return pd.DataFrame(
        [
            {
                "lap_time": 90.5,
                "tyre_age": 1,
                "compound": "SOFT",
                "lap_number": 10,
                "laps_remaining": 40,
                "track_temp": 35.0,
                "air_temp": 25.0,
                "humidity": 40.0,
                "circuit": "Abu Dhabi",
                "year": 2025,
                "team": "Red Bull",
                "driver": "VER",
                "gap_ahead": 2.0,
                "in_traffic": False,
                "track_status": "Green",
            },
            {
                "lap_time": 91.0,
                "tyre_age": 2,
                "compound": "SOFT",
                "lap_number": 11,
                "laps_remaining": 39,
                "track_temp": 35.0,
                "air_temp": 25.0,
                "humidity": 40.0,
                "circuit": "Abu Dhabi",
                "year": 2025,
                "team": "Red Bull",
                "driver": "VER",
                "gap_ahead": 1.5,
                "in_traffic": False,
                "track_status": "Green",
            },
        ]
    )


def test_validation_accepts_well_formed_rows():
    out = validate_training_df(_valid_df())
    assert len(out) == 2
    assert list(out.columns) == list(_valid_df().columns)


def test_validation_rejects_missing_target_column():
    df = _valid_df().drop(columns=["lap_time"])
    try:
        validate_training_df(df)
    except pa.errors.SchemaError:
        return
    raise AssertionError("expected SchemaError for missing lap_time column")


def test_validation_rejects_negative_lap_time():
    df = _valid_df().copy()
    df.loc[0, "lap_time"] = -1.0
    try:
        validate_training_df(df)
    except pa.errors.SchemaError:
        return
    raise AssertionError("expected SchemaError for negative lap_time")


def test_validation_rejects_humidity_out_of_range():
    df = _valid_df().copy()
    df.loc[0, "humidity"] = 110.0
    try:
        validate_training_df(df)
    except pa.errors.SchemaError:
        return
    raise AssertionError("expected SchemaError for humidity > 100")
