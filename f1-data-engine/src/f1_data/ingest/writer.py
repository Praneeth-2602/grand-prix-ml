"""Raw JSON writer for OpenF1 data."""

import json
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path("data/raw")


def write_raw(session_key: int, endpoint: str, data: dict | list) -> Path:
    """Write untouched OpenF1 JSON plus fetched_at timestamp to data/raw/<session_key>/<endpoint>.json.

    OpenF1 endpoints return lists of records, which are stored under the
    endpoint key so the raw file stays a single JSON object.
    """
    session_dir = DATA_DIR / str(session_key)
    session_dir.mkdir(parents=True, exist_ok=True)
    path = session_dir / f"{endpoint}.json"
    if isinstance(data, list):
        payload: dict = {endpoint: data}
    else:
        payload = dict(data)
    payload["fetched_at"] = datetime.now(timezone.utc).isoformat()
    path.write_text(json.dumps(payload, indent=2))
    return path
