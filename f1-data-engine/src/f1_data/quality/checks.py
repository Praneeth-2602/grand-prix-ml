"""Quality checks: missing drivers and gap_flag on time-ordered rows."""

import re
from datetime import timedelta

import numpy as np
import pandas as pd

_UNITS = {"s": "s", "ms": "ms", "us": "us", "m": "m", "min": "m", "h": "h", "d": "D"}
_THRESHOLD_RE = re.compile(r"(\d+)\s*(s|ms|us|m|min|h|d)")


def _to_timedelta64(value) -> np.timedelta64:
    """Normalise a gap threshold to numpy timedelta64 without pandas Timedelta."""
    if isinstance(value, np.timedelta64):
        return value
    if isinstance(value, pd.Timedelta):
        return value.to_timedelta64()
    if isinstance(value, timedelta):
        return np.timedelta64(int(value.total_seconds()), "s")
    if isinstance(value, str):
        match = _THRESHOLD_RE.fullmatch(value.strip())
        if match is None:
            raise ValueError(f"unsupported gap_threshold: {value!r}")
        return np.timedelta64(int(match.group(1)), _UNITS[match.group(2)])
    return np.timedelta64(value)


def check_missing_drivers(drivers_df: pd.DataFrame, laps_df: pd.DataFrame) -> list[str]:
    """Drivers observed in laps that are not registered in the drivers table."""
    if drivers_df.empty or "driver" not in drivers_df.columns:
        return []
    if laps_df.empty or "driver" not in laps_df.columns:
        return []
    registered = set(drivers_df["driver"].dropna().unique())
    observed = set(laps_df["driver"].dropna().unique())
    return sorted(observed - registered)


def detect_gaps(
    df: pd.DataFrame, gap_threshold: str | pd.Timedelta | np.timedelta64 = "30s"
) -> pd.DataFrame:
    """Return `df` with a `gap_flag` column: True where the gap from the
    previous row of the same driver (time-ordered) exceeds `gap_threshold`.

    Stores `gap_flag` instead of silently interpolating across long gaps.
    """
    df = df.copy()
    df["gap_flag"] = False
    if df.empty or not {"driver", "date_start"}.issubset(df.columns):
        return df
    threshold = _to_timedelta64(gap_threshold)
    ordered = df.sort_values(["driver", "date_start"], kind="mergesort")
    timestamps = pd.to_datetime(ordered["date_start"], utc=True, errors="coerce")
    gaps = timestamps.groupby(ordered["driver"]).diff()
    flags = gaps.gt(threshold).fillna(False).astype(bool)
    # Unparseable timestamps (NaT) can't be trusted: flag them, and the row right
    # after each one, so a bad timestamp is never silently treated as a clean gap.
    is_nat = timestamps.isna()
    prev_nat = (
        is_nat.astype(int)
        .groupby(ordered["driver"])
        .shift(1)
        .fillna(0)
        .astype(bool)
    )
    ordered["gap_flag"] = flags | is_nat | prev_nat
    return ordered.sort_index()
