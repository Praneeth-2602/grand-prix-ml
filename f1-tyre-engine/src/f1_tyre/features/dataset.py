"""Dataset builder for tyre degradation modelling (M1).

Reads f1_data lap output, builds training rows (spec section 4.1), computes
tyre_age, applies filtering, and returns (DataFrame, FilterReport).

f1_data has no real silver/gold output on disk yet, so the reader targets the
f1_data silver layout ({data_path}/{session_key}/laps.parquet); tests use
synthetic fixtures and real f1_data integration is flagged for later.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from .features import compute_tyre_age
from .filtering import filter_laps

# Training row columns per spec section 4.1.
TRAINING_COLUMNS = [
    "lap_time",
    "tyre_age",
    "compound",
    "lap_number",
    "laps_remaining",
    "track_temp",
    "air_temp",
    "humidity",
    "circuit",
    "year",
    "team",
    "driver",
    "gap_ahead",
    "in_traffic",
    "track_status",
]


def build_dataset(
    session_key: int,
    data_version: str,
    data_path: str | Path,
) -> tuple[pd.DataFrame, object]:
    """Build a filtered tyre training dataset for one session.

    Reads `{data_path}/{session_key}/laps.parquet` (f1_data silver output),
    computes tyre_age, selects the training columns, applies filtering rules,
    and returns the kept DataFrame plus a FilterReport with per-rule removal
    counts.

    data_version is accepted for interface compatibility with the pinned
    f1_data package; it is not used for filtering in M1.
    """
    data_path = Path(data_path)
    parquet_path = data_path / str(session_key) / "laps.parquet"
    df = pd.read_parquet(parquet_path)

    df = compute_tyre_age(df)
    kept_df, report = filter_laps(df)
    kept_df = kept_df[TRAINING_COLUMNS]
    return kept_df, report
