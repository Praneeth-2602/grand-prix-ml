"""Offline feature reference: replays events through the same logic as RaceState.

Used by the skew test to prove online features equal offline features for the
same lap sequence.
"""

from __future__ import annotations

from typing import Any


def compute_offline_features(events: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Replay events in order and return per-driver feature dicts.

    Mirrors RaceState.process_event logic without idempotency dedup, since the
    caller passes each event exactly once. Returns {driver: {stint, tyre_age,
    compound, lap, gap, traffic}}.
    """
    driver_state: dict[str, dict[str, Any]] = {}

    for event in events:
        driver = event["driver"]
        lap = int(event["lap"])
        compound = str(event.get("compound", "SOFT"))
        tyre_age = int(event.get("tyre_age", 1))
        pit_out = bool(event.get("pit_out", False))

        if driver not in driver_state:
            driver_state[driver] = {
                "session_key": event.get("session_key"),
                "driver": driver,
                "stint": 1,
                "tyre_age": 1,
                "compound": compound,
                "lap": 0,
                "gap": 0.0,
                "traffic": False,
            }

        ds = driver_state[driver]

        if pit_out:
            ds["stint"] += 1
            ds["tyre_age"] = 1
            ds["compound"] = compound
        else:
            ds["tyre_age"] = tyre_age
            ds["compound"] = compound

        ds["lap"] = lap
        ds["gap"] = float(event.get("gap", 0.0)) if "gap" in event else ds["gap"]

    return driver_state
