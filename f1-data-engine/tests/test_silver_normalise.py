"""Tests for silver normalisation: dedup, UTC session clock, Parquet output."""

import json
from pathlib import Path

import pandas as pd
import pytest
from pandera.errors import SchemaError, SchemaErrors

from f1_data.silver.normalise import (
    SILVER_DIR,
    align_to_session_clock,
    normalise_endpoint,
    write_silver,
)

SESSIONS_RAW = [
    {
        "session_key": 123,
        "year": 2025,
        "country_name": "Abu Dhabi",
        "session_name": "Race",
        "date_start": "2025-12-07T13:00:00Z",
        "date_end": "2025-12-07T15:00:00Z",
    },
    {
        "session_key": 123,
        "year": 2025,
        "country_name": "Abu Dhabi",
        "session_name": "Race",
        "date_start": "2025-12-07T13:00:00Z",
        "date_end": "2025-12-07T15:00:00Z",
    },
    {
        "session_key": 123,
        "year": 2025,
        "country_name": "Abu Dhabi",
        "session_name": "Race",
        "date_start": "2025-12-07T14:00:00Z",
        "date_end": "2025-12-07T16:00:00Z",
    },
]


def _write_raw(raw_dir: Path, session_key: int, endpoint: str, records) -> None:
    (raw_dir / str(session_key)).mkdir(parents=True, exist_ok=True)
    (raw_dir / str(session_key) / f"{endpoint}.json").write_text(
        json.dumps(records, indent=2)
    )


def test_normalise_endpoint_returns_utc_timestamps(tmp_path, monkeypatch):
    raw_dir = tmp_path / "raw"
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", raw_dir)
    _write_raw(raw_dir, 123, "sessions", SESSIONS_RAW)
    df = normalise_endpoint(123, "sessions")
    assert pd.api.types.is_datetime64_any_dtype(df["date_start"])
    assert df["date_start"].dt.tz is not None  # UTC


def test_normalise_endpoint_deduplicates(tmp_path, monkeypatch):
    raw_dir = tmp_path / "raw"
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", raw_dir)
    _write_raw(raw_dir, 123, "sessions", SESSIONS_RAW)
    df = normalise_endpoint(123, "sessions")
    assert len(df) == 2  # duplicate row collapsed


def test_align_to_session_clock_converts_naive_to_utc():
    df = pd.DataFrame(
        {
            "session_key": [123, 123],
            "date_start": ["2025-12-07T13:00:00", "2025-12-07T14:00:00"],
        }
    )
    result = align_to_session_clock(df)
    assert result["date_start"].dt.tz is not None
    assert str(result["date_start"].dt.tz) == "UTC"


def test_align_to_session_clock_only_converts_explicit_timestamp_columns():
    """'date_of_birth' contains 'date' but is not a session timestamp: leave it alone."""
    df = pd.DataFrame(
        {
            "session_key": [123, 123],
            "driver": ["VER", "VER"],
            "date_start": ["2025-12-07T13:00:00Z", "2025-12-07T14:00:00Z"],
            "date_of_birth": ["1997-09-30", "1997-09-30"],
        }
    )
    result = align_to_session_clock(df)
    assert result["date_start"].dt.tz is not None  # converted to UTC
    assert not pd.api.types.is_datetime64_any_dtype(result["date_of_birth"])
    assert list(result["date_of_birth"]) == ["1997-09-30", "1997-09-30"]


def test_write_silver_writes_parquet(tmp_path, monkeypatch):
    raw_dir = tmp_path / "raw"
    silver_dir = tmp_path / "silver"
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", raw_dir)
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", silver_dir)
    _write_raw(raw_dir, 123, "sessions", SESSIONS_RAW[:1])
    df = normalise_endpoint(123, "sessions")
    path = write_silver(df, 123, "sessions")
    assert path.exists()
    assert path.parent.name == "123"
    assert path.suffix == ".parquet"
    back = pd.read_parquet(path)
    assert len(back) == len(df)


def test_normalise_endpoint_rejects_invalid_session_key(tmp_path, monkeypatch):
    """A session_key that cannot be coerced to int must fail validation."""
    raw_dir = tmp_path / "raw"
    monkeypatch.setattr("f1_data.silver.normalise.RAW_DIR", raw_dir)
    bad = [
        {"session_key": "not-a-number", "year": 2025, "country_name": "X", "session_name": "Race"}
    ]
    _write_raw(raw_dir, 123, "sessions", bad)
    with pytest.raises((SchemaError, SchemaErrors)):
        normalise_endpoint(123, "sessions")
