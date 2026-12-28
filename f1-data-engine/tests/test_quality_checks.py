"""Tests for quality checks: missing drivers, gap_flag, per-session report."""

import pandas as pd

from f1_data.quality.checks import check_missing_drivers, detect_gaps
from f1_data.quality.report import generate_quality_report

DRIVERS = pd.DataFrame(
    {
        "driver": ["VER", "NOR", "PIA"],
        "name": ["Max Verstappen", "Lando Norris", "Oscar Piastri"],
        "team": ["Red Bull", "McLaren", "McLaren"],
    }
)

LAPS_ALL_REGISTERED = pd.DataFrame(
    {
        "session_key": [123, 123, 123],
        "driver": ["VER", "NOR", "PIA"],
        "lap_number": [1, 1, 1],
        "lap_time": [90.5, 91.2, 89.8],
        "date_start": [
            "2025-12-07T13:00:00Z",
            "2025-12-07T13:00:00Z",
            "2025-12-07T13:00:00Z",
        ],
    }
)

LAPS_WITH_MISSING_DRIVER = pd.DataFrame(
    {
        "session_key": [123, 123, 123],
        "driver": ["VER", "HUL", "PIA"],
        "lap_number": [1, 1, 1],
        "lap_time": [90.5, 92.0, 89.8],
        "date_start": [
            "2025-12-07T13:00:00Z",
            "2025-12-07T13:00:00Z",
            "2025-12-07T13:00:00Z",
        ],
    }
)

LAPS_WITH_GAP = pd.DataFrame(
    {
        "session_key": [123, 123, 123, 123],
        "driver": ["VER", "VER", "NOR", "NOR"],
        "lap_number": [1, 2, 1, 2],
        "lap_time": [90.5, 91.0, 90.0, 90.5],
        "date_start": [
            "2025-12-07T13:00:00Z",  # VER lap 1
            "2025-12-07T13:05:00Z",  # VER lap 2 -> 5 min gap, flagged
            "2025-12-07T13:00:00Z",  # NOR lap 1
            "2025-12-07T13:00:30Z",  # NOR lap 2 -> 30 s gap, not flagged
        ],
    }
)


def _write_silver(silver_dir, session_key: int, endpoint: str, df: pd.DataFrame) -> None:
    (silver_dir / str(session_key)).mkdir(parents=True, exist_ok=True)
    df.to_parquet(silver_dir / str(session_key) / f"{endpoint}.parquet", index=False)


def test_check_missing_drivers_reports_unregistered_driver():
    missing = check_missing_drivers(DRIVERS, LAPS_WITH_MISSING_DRIVER)
    assert missing == ["HUL"]


def test_check_missing_drivers_empty_when_all_registered():
    missing = check_missing_drivers(DRIVERS, LAPS_ALL_REGISTERED)
    assert missing == []


def test_detect_gaps_flags_long_gap_per_driver():
    flagged = detect_gaps(LAPS_WITH_GAP, gap_threshold="30s")
    ver_gap = flagged[(flagged["driver"] == "VER") & (flagged["lap_number"] == 2)]
    nor_gap = flagged[(flagged["driver"] == "NOR") & (flagged["lap_number"] == 2)]
    assert bool(ver_gap["gap_flag"].iloc[0]) is True
    assert bool(nor_gap["gap_flag"].iloc[0]) is False


def test_generate_quality_report_shape(tmp_path, monkeypatch):
    silver_dir = tmp_path / "silver"
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", silver_dir)
    _write_silver(silver_dir, 123, "drivers", DRIVERS)
    _write_silver(silver_dir, 123, "laps", LAPS_ALL_REGISTERED)
    report = generate_quality_report(123)
    assert report["session_key"] == 123
    assert "row_counts" in report and isinstance(report["row_counts"], dict)
    assert "missing_drivers" in report and isinstance(report["missing_drivers"], list)
    assert "gap_flags" in report and isinstance(report["gap_flags"], int)


def test_generate_quality_report_flags_missing_drivers_and_gaps(tmp_path, monkeypatch):
    silver_dir = tmp_path / "silver"
    monkeypatch.setattr("f1_data.silver.normalise.SILVER_DIR", silver_dir)
    _write_silver(silver_dir, 123, "drivers", DRIVERS)
    _write_silver(silver_dir, 123, "laps", LAPS_WITH_MISSING_DRIVER)
    report = generate_quality_report(123)
    assert "HUL" in report["missing_drivers"]
    assert report["gap_flags"] == 0
    # Re-run is idempotent; swapping in gapped laps changes gap_flags only.
    _write_silver(silver_dir, 123, "laps", LAPS_WITH_GAP)
    report = generate_quality_report(123)
    assert report["gap_flags"] == 1


def test_detect_gaps_minute_threshold_is_seconds():
    """'5m' means five minutes (not five months); numpy has no minute unit."""
    gappy = pd.DataFrame(
        {
            "session_key": [123, 123],
            "driver": ["VER", "VER"],
            "lap_number": [1, 2],
            "lap_time": [90.5, 91.0],
            "date_start": ["2025-12-07T13:00:00Z", "2025-12-07T13:06:00Z"],
        }
    )
    flagged = detect_gaps(gappy, gap_threshold="5m")
    assert bool(flagged["gap_flag"].iloc[1]) is True


def test_detect_gaps_hour_and_second_thresholds():
    gappy = pd.DataFrame(
        {
            "session_key": [123, 123],
            "driver": ["VER", "VER"],
            "lap_number": [1, 2],
            "lap_time": [90.5, 91.0],
            "date_start": ["2025-12-07T13:00:00Z", "2025-12-07T14:01:00Z"],
        }
    )
    assert bool(detect_gaps(gappy, gap_threshold="1h")["gap_flag"].iloc[1]) is True
    close = pd.DataFrame(
        {
            "session_key": [123, 123],
            "driver": ["VER", "VER"],
            "lap_number": [1, 2],
            "lap_time": [90.5, 91.0],
            "date_start": ["2025-12-07T13:00:00Z", "2025-12-07T13:00:45Z"],
        }
    )
    assert bool(detect_gaps(close, gap_threshold="1h")["gap_flag"].iloc[1]) is False


def test_detect_gaps_flags_unparseable_timestamps():
    """Bad timestamps are flagged, never silently treated as clean."""
    dirty = pd.DataFrame(
        {
            "session_key": [123, 123, 123],
            "driver": ["VER", "VER", "VER"],
            "lap_number": [1, 2, 3],
            "lap_time": [90.5, 91.0, 91.5],
            "date_start": [
                "2025-12-07T13:00:00Z",
                "not-a-timestamp",
                "2025-12-07T13:05:00Z",
            ],
        }
    )
    flagged = detect_gaps(dirty)
    assert bool(flagged["gap_flag"].iloc[1]) is True
    assert bool(flagged["gap_flag"].iloc[2]) is True
