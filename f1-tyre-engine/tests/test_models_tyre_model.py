"""Unit tests for TyreModel (M6 package interface).

Covers expected_lap_time (single + batch), degradation_curve, cliff_age and
semantic versioning. Batch prediction must match single-row prediction and be
fast enough for simulator tight loops.
"""

from __future__ import annotations

from f1_tyre.api_types import LapContext


def test_tyre_model_version_is_semantic(tyre_model):
    assert tyre_model.version == "0.1.0"
    major, minor, patch = tyre_model.version.split(".")
    assert int(major) >= 0 and int(minor) >= 0 and int(patch) >= 0


def test_expected_lap_time_returns_prediction(tyre_model):
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    pred = tyre_model.expected_lap_time(ctx, tyre_age=10, compound="SOFT")
    assert pred.mean > 0
    assert pred.lower <= pred.mean <= pred.upper
    assert pred.model_version == tyre_model.model_version


def test_expected_lap_times_batch_matches_single(tyre_model):
    ctx = LapContext(circuit="Monaco", year=2025, driver="NOR")
    rows = [(ctx, age, "SOFT") for age in range(1, 16)]
    singles = [tyre_model.expected_lap_time(ctx, age, "SOFT") for age in range(1, 16)]
    batch = tyre_model.expected_lap_times(rows)
    assert len(batch) == len(singles)
    for single, batched in zip(singles, batch):
        assert batched.mean == single.mean
        assert batched.lower == single.lower
        assert batched.upper == single.upper
        assert batched.model_version == single.model_version


def test_expected_lap_times_empty(tyre_model):
    assert tyre_model.expected_lap_times([]) == []


def test_degradation_curve_is_monotonic_non_decreasing(tyre_model):
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    ages = list(range(1, 31))
    curve = tyre_model.degradation_curve(ctx, "SOFT", ages)
    assert curve.compound == "SOFT"
    assert curve.ages == ages
    assert len(curve.mean) == len(curve.lower) == len(curve.upper) == len(ages)
    # Monotone constraint on tyre age: mean never decreases as tyres age.
    assert all(
        curve.mean[i] <= curve.mean[i + 1] + 1e-9 for i in range(len(curve.mean) - 1)
    )
    # Intervals bracket the mean.
    assert all(
        curve.lower[i] <= curve.mean[i] <= curve.upper[i] for i in range(len(ages))
    )


def test_cliff_age_returns_int_or_none(tyre_model):
    ctx = LapContext(circuit="Abu Dhabi", year=2025, driver="VER")
    result = tyre_model.cliff_age(ctx, "SOFT")
    assert result is None or (isinstance(result, int) and 1 <= result <= 50)
