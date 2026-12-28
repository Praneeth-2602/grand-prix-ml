"""manifest.json publication for a session."""

import json
from pathlib import Path

DATA_DIR = Path("data")


def write_manifest(
    session_key: int,
    schema_version: str,
    data_version: str,
    row_counts: dict,
    checksums: dict,
) -> Path:
    """Write manifest.json with schema_version, data_version, row counts, checksums.

    Lives at data/<session_key>/manifest.json and is idempotent: re-runs overwrite
    the same file.
    """
    session_dir = DATA_DIR / str(session_key)
    session_dir.mkdir(parents=True, exist_ok=True)
    path = session_dir / "manifest.json"
    manifest = {
        "schema_version": schema_version,
        "data_version": data_version,
        "row_counts": dict(row_counts),
        "checksums": dict(checksums),
    }
    path.write_text(json.dumps(manifest, indent=2))
    return path
