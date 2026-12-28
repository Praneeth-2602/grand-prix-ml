"""Silver normalisation: deduplication, UTC session clock, Parquet output."""

import json
from pathlib import Path

import pandas as pd

from f1_data.schemas.silver import (
    SilverDriversSchema,
    SilverLapsSchema,
    SilverSessionsSchema,
)

RAW_DIR = Path("data/raw")
SILVER_DIR = Path("data/silver")

# Pandera schema per silver endpoint, used to validate normalised output.
SILVER_SCHEMAS = {
    "sessions": SilverSessionsSchema,
    "drivers": SilverDriversSchema,
    "laps": SilverLapsSchema,
}

# OpenF1 API column names -> internal silver schema column names.
# OpenF1 returns driver_number/full_name/team_name; we normalise to driver/name/team.
COLUMN_RENAMES = {
    "drivers": {
        "driver_number": "driver",
        "full_name": "name",
        "team_name": "team",
    },
    "laps": {
        "driver_number": "driver",
        "lap_duration": "lap_time",
    },
}

# Explicit session-timestamp columns — one session clock (UTC). Columns whose
# names merely *contain* "date"/"time"/"at" (e.g. date_of_birth) are NOT
# session timestamps and must be left untouched.
TIMESTAMP_COLUMNS = ("date_start", "date_end")


def _load_records(session_key: int, endpoint: str) -> list[dict]:
    """Load raw JSON records for one endpoint, tolerating write_raw wrappers."""
    path = RAW_DIR / str(session_key) / f"{endpoint}.json"
    raw = json.loads(path.read_text())
    if isinstance(raw, list):
        return [r for r in raw if isinstance(r, dict)]
    if isinstance(raw, dict):
        if endpoint in raw and isinstance(raw[endpoint], list):
            return [r for r in raw[endpoint] if isinstance(r, dict)]
        return [{k: v for k, v in raw.items() if k != "fetched_at"}]
    return []


def align_to_session_clock(df: pd.DataFrame) -> pd.DataFrame:
    """Convert only the explicit session-timestamp columns to UTC-aware datetime
    (one session clock). Other columns are left untouched."""
    df = df.copy()
    for col in TIMESTAMP_COLUMNS:
        if col not in df.columns:
            continue
        try:
            df[col] = pd.to_datetime(df[col], utc=True, errors="raise")
        except (ValueError, TypeError):
            continue
    return df


def normalise_endpoint(session_key: int, endpoint: str) -> pd.DataFrame:
    """Read raw JSON for an endpoint, deduplicate, align to the UTC session clock."""
    records = _load_records(session_key, endpoint)
    df = pd.DataFrame(records)
    if df.empty:
        return df
    # Rename OpenF1 API columns to internal silver schema names.
    renames = COLUMN_RENAMES.get(endpoint, {})
    if renames:
        df = df.rename(columns=renames)
    df = align_to_session_clock(df)
    # Convert list-typed values to strings so drop_duplicates can hash them.
    # OpenF1 may return nested arrays (e.g. stint data) in some columns.
    for col in df.columns:
        mask = df[col].apply(lambda x: isinstance(x, list))
        if mask.any():
            df.loc[mask, col] = df.loc[mask, col].apply(lambda x: str(x))
    df = df.drop_duplicates().reset_index(drop=True)
    schema = SILVER_SCHEMAS.get(endpoint)
    if schema is not None:
        df = schema.validate(df)
    return df


def write_silver(df: pd.DataFrame, session_key: int, endpoint: str) -> Path:
    """Write a normalised DataFrame to data/silver/<session_key>/<endpoint>.parquet."""
    session_dir = SILVER_DIR / str(session_key)
    session_dir.mkdir(parents=True, exist_ok=True)
    path = session_dir / f"{endpoint}.parquet"
    df.to_parquet(path, index=False)
    return path
