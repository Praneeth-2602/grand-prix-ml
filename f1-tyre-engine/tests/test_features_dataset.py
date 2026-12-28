"""Tests for the dataset builder (M1).

build_dataset reads f1_data lap output, builds training rows (spec section 4.1),
computes tyre_age, applies filtering, and returns (DataFrame, FilterReport).
f1_data has no real silver/gold output on disk yet, so tests use synthetic
fixtures; real f1_data integration is flagged for later.
"""

from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from f1_tyre.features.dataset import build_dataset


def _write_laps_parquet(path: Path, rows: list[dict]) -> None:
    df = pd.DataFrame(rows)
    table = pa.Table.from_pandas(df)
    pq.write_table(table, path)


def test_build_dataset_returns_filtered_training_rows(tmp_path):
    session_key = 123
    data_version = "2025"
    session_dir = tmp_path / str(session_key)
    session_dir.mkdir(parents=True, exist_ok=True)

    rows = [
        # lap 1 -> filtered by lap1 rule
        {
            "driver": "VER", "lap_number": 1, "stint_start_lap": 1,
            "lap_time": 95.0, "compound": "SOFT", "laps_remaining": 52,
            "track_temp": 35.0, "air_temp": 25.0, "humidity": 40.0,
            "circuit": "Abu Dhabi", "year": 2025, "team": "Red Bull",
            "gap_ahead": 2.0, "in_traffic": False, "track_status": "Green",
            "is_lap1": True, "is_inlap": False, "is_outlap": False, "is_wet": False,
        },
        # wet lap -> filtered by wet rule
        {
            "driver": "VER", "lap_number": 2, "stint_start_lap": 1,
            "lap_time": 110.0, "compound": "SOFT", "laps_remaining": 51,
            "track_temp": 28.0, "air_temp": 22.0, "humidity": 85.0,
            "circuit": "Abu Dhabi", "year": 2025, "team": "Red Bull",
            "gap_ahead": 3.0, "in_traffic": False, "track_status": "Green",
            "is_lap1": False, "is_inlap": False, "is_outlap": False, "is_wet": True,
        },
        # SC lap -> filtered by sc_vsc_red rule
        {
            "driver": "VER", "lap_number": 3, "stint_start_lap": 1,
            "lap_time": 120.0, "compound": "SOFT", "laps_remaining": 50,
            "track_temp": 30.0, "air_temp": 24.0, "humidity": 60.0,
            "circuit": "Abu Dhabi", "year": 2025, "team": "Red Bull",
            "gap_ahead": 1.0, "in_traffic": False, "track_status": "SC",
            "is_lap1": False, "is_inlap": False, "is_outlap": False, "is_wet": False,
        },
        # good lap -> kept
        {
            "driver": "VER", "lap_number": 4, "stint_start_lap": 1,
            "lap_time": 90.5, "compound": "SOFT", "laps_remaining": 49,
            "track_temp": 35.0, "air_temp": 25.0, "humidity": 40.0,
            "circuit": "Abu Dhabi", "year": 2025, "team": "Red Bull",
            "gap_ahead": 2.0, "in_traffic": False, "track_status": "Green",
            "is_lap1": False, "is_inlap": False, "is_outlap": False, "is_wet": False,
        },
        # another good lap -> kept
        {
            "driver": "VER", "lap_number": 5, "stint_start_lap": 1,
            "lap_time": 91.0, "compound": "SOFT", "laps_remaining": 48,
            "track_temp": 35.0, "air_temp": 25.0, "humidity": 40.0,
            "circuit": "Abu Dhabi", "year": 2025, "team": "Red Bull",
            "gap_ahead": 2.0, "in_traffic": False, "track_status": "Green",
            "is_lap1": False, "is_inlap": False, "is_outlap": False, "is_wet": False,
        },
    ]
    _write_laps_parquet(session_dir / "laps.parquet", rows)

    df, report = build_dataset(session_key=session_key, data_version=data_version, data_path=tmp_path)

    # Expected training row columns (spec section 4.1).
    expected_cols = {
        "lap_time", "tyre_age", "compound", "lap_number", "laps_remaining",
        "track_temp", "air_temp", "humidity", "circuit", "year", "team",
        "driver", "gap_ahead", "in_traffic", "track_status",
    }
    assert expected_cols.issubset(set(df.columns)), f"missing: {expected_cols - set(df.columns)}"

    # Only the two good laps kept.
    assert len(df) == 2
    assert list(df["lap_number"]) == [4, 5]

    # tyre_age computed correctly (lap 4 -> age 4, lap 5 -> age 5).
    assert list(df["tyre_age"]) == [4, 5]

    # Filtering report: 3 removed (lap1, wet, sc_vsc_red), 2 kept.
    assert report.kept == 2
    assert report.removed["lap1"] == 1
    assert report.removed["wet"] == 1
    assert report.removed["sc_vsc_red"] == 1
    assert report.kept + sum(report.removed.values()) == 5
