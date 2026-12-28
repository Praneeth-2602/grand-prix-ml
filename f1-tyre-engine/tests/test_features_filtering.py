"""Tests for tyre dataset filtering rules (M1).

Filtering excludes/flags lap 1, in-laps and out-laps, SC/VSC/red flag,
wet laps, traffic-affected laps, and statistical outliers within a stint.
The count removed per rule is logged per dataset build.
"""

import pandas as pd

from f1_tyre.features.filtering import filter_laps, FilterReport


def make_lap(**overrides):
    base = {
        "lap_time": 90.0,
        "tyre_age": 5,
        "compound": "SOFT",
        "lap_number": 5,
        "laps_remaining": 20,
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
        "is_lap1": False,
        "is_inlap": False,
        "is_outlap": False,
        "is_wet": False,
    }
    base.update(overrides)
    return base


def test_filter_removes_lap1_inlap_outlap():
    df = pd.DataFrame(
        [
            make_lap(lap_number=1, is_lap1=True),
            make_lap(lap_number=2, is_inlap=True),
            make_lap(lap_number=3, is_outlap=True),
            make_lap(lap_number=4),
        ]
    )
    kept, report = filter_laps(df)
    assert len(kept) == 1
    assert kept.iloc[0]["lap_number"] == 4
    assert report.removed["lap1"] == 1
    assert report.removed["inlap"] == 1
    assert report.removed["outlap"] == 1


def test_filter_removes_sc_vsc_redflag_and_wet():
    df = pd.DataFrame(
        [
            make_lap(track_status="SC"),
            make_lap(track_status="VSC"),
            make_lap(track_status="Red"),
            make_lap(is_wet=True),
            make_lap(track_status="Green", is_wet=False),
        ]
    )
    kept, report = filter_laps(df)
    assert len(kept) == 1
    assert report.removed["sc_vsc_red"] == 3
    assert report.removed["wet"] == 1


def test_filter_removes_traffic_and_outliers():
    df = pd.DataFrame(
        [
            make_lap(in_traffic=True),
            make_lap(lap_time=90.0, tyre_age=1),
            make_lap(lap_time=90.0, tyre_age=2),
            make_lap(lap_time=90.0, tyre_age=3),
            make_lap(lap_time=90.0, tyre_age=4),
            make_lap(lap_time=90.0, tyre_age=5),
            make_lap(lap_time=200.0, tyre_age=6),  # outlier
        ]
    )
    kept, report = filter_laps(df)
    assert report.removed["traffic"] == 1
    assert report.removed["outlier"] == 1
    # No lap should exceed 200s; outlier removed.
    assert (kept["lap_time"] < 200.0).all()


def test_filter_report_totals_match():
    df = pd.DataFrame(
        [
            make_lap(is_lap1=True),
            make_lap(is_wet=True),
            make_lap(track_status="SC"),
            make_lap(),
        ]
    )
    kept, report = filter_laps(df)
    assert len(kept) + sum(report.removed.values()) == len(df)
    assert report.kept == 1
