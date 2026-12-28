"""Per-session quality report built from silver Parquet."""

from pathlib import Path

import pandas as pd

from f1_data.quality.checks import check_missing_drivers, detect_gaps
from f1_data.silver import normalise


def _read_session_silver(session_key: int) -> dict[str, pd.DataFrame]:
    session_dir = normalise.SILVER_DIR / str(session_key)
    frames: dict[str, pd.DataFrame] = {}
    if session_dir.exists():
        for path in sorted(session_dir.glob("*.parquet")):
            frames[path.stem] = pd.read_parquet(path)
    return frames


def generate_quality_report(session_key: int) -> dict:
    """Build a per-session quality report from all silver endpoints.

    Keys: session_key, endpoints, row_counts, missing_drivers, gap_flags.
    Re-runnable and idempotent: derived purely from silver Parquet.
    """
    frames = _read_session_silver(session_key)
    report = {
        "session_key": session_key,
        "endpoints": sorted(frames),
        "row_counts": {name: len(df) for name, df in frames.items()},
        "missing_drivers": [],
        "gap_flags": 0,
    }
    laps = frames.get("laps")
    drivers = frames.get("drivers")
    if laps is not None and "driver" in laps.columns:
        if drivers is not None:
            report["missing_drivers"] = check_missing_drivers(drivers, laps)
        gapped = detect_gaps(laps)
        report["gap_flags"] = int(gapped["gap_flag"].sum())
    return report
