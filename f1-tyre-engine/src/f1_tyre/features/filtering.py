"""Filtering rules for tyre dataset construction (M1).

Excludes lap 1, in-laps and out-laps, SC/VSC/red flag, wet, traffic-affected,
and statistical outlier laps. Returns the kept frame plus a FilterReport with
the count removed per rule.
"""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

_SC_VSC_RED = {"SC", "VSC", "Red"}


@dataclass(frozen=True)
class FilterReport:
    kept: int
    removed: dict[str, int]


def filter_laps(df: pd.DataFrame) -> tuple[pd.DataFrame, FilterReport]:
    """Apply filtering rules and return (kept_laps, report).

    Each lap is removed at most once, for the first matching rule in this
    order: lap1, inlap, outlap, sc_vsc_red, wet, traffic, outlier.
    """
    df = df.copy()
    removed: dict[str, int] = {}
    keep = pd.Series(True, index=df.index, dtype=bool)

    def apply(cond: pd.Series, name: str) -> None:
        nonlocal keep
        hit = cond.reindex(df.index).fillna(False) & keep
        removed[name] = int(hit.sum())
        keep = keep & ~hit

    apply(df["is_lap1"], "lap1")
    apply(df["is_inlap"], "inlap")
    apply(df["is_outlap"], "outlap")
    apply(df["track_status"].isin(_SC_VSC_RED), "sc_vsc_red")
    apply(df["is_wet"], "wet")
    apply(df["in_traffic"], "traffic")

    # Statistical outlier detection (IQR) on the remaining laps.
    outlier_mask = pd.Series(False, index=df.index, dtype=bool)
    remaining = df[keep]
    if not remaining.empty:
        q1 = remaining["lap_time"].quantile(0.25)
        q3 = remaining["lap_time"].quantile(0.75)
        iqr = q3 - q1
        upper = q3 + 1.5 * iqr
        lower = q1 - 1.5 * iqr
        is_outlier = (remaining["lap_time"] < lower) | (remaining["lap_time"] > upper)
        outlier_mask.loc[remaining.index] = is_outlier
    removed["outlier"] = int(outlier_mask.sum())
    keep = keep & ~outlier_mask

    kept_df = df[keep]
    return kept_df, FilterReport(kept=int(keep.sum()), removed=removed)
