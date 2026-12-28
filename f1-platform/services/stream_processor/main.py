"""Stream processor: per-driver race state and scoring request emission.

Consumes lap-completed events, tracks per-driver state (stint, tyre age,
compound, gap, traffic), and emits scoring requests for completed laps.
Idempotent: the same event key processed twice yields identical state.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from kafka import KafkaConsumer

# A driver is in traffic when within TRAFFIC_ZONE seconds of the car ahead.
TRAFFIC_ZONE = 1.0


class RaceState:
    """Per-driver race state tracked by the stream processor."""

    def __init__(self) -> None:
        self.driver_state: dict[str, dict[str, Any]] = {}
        self._processed: set[str] = set()

    def _event_key(self, event: dict[str, Any]) -> str:
        return f"{event.get('session_key')}:{event.get('driver')}:{event.get('lap')}"


def process_event(state: RaceState, event: dict[str, Any]) -> list[dict[str, Any]]:
    """Process one lap-completed event, update state, emit scoring requests.

    Idempotent: events already processed (same session:driver:lap key) are
    skipped. Returns scoring requests for downstream prediction service.
    """
    key = state._event_key(event)
    if key in state._processed:
        return []
    state._processed.add(key)

    driver = event["driver"]
    lap = int(event["lap"])
    compound = str(event.get("compound", "SOFT"))
    tyre_age = int(event.get("tyre_age", 1))
    pit_out = bool(event.get("pit_out", False))

    if driver not in state.driver_state:
        state.driver_state[driver] = {
            "session_key": event.get("session_key"),
            "driver": driver,
            "stint": 1,
            "tyre_age": 1,
            "compound": compound,
            "lap": 0,
            "gap": 0.0,
            "traffic": False,
        }

    ds = state.driver_state[driver]

    # Pit out starts a new stint with fresh tyres.
    if pit_out:
        ds["stint"] += 1
        ds["tyre_age"] = 1
        ds["compound"] = compound
    else:
        ds["tyre_age"] = tyre_age
        ds["compound"] = compound

    ds["lap"] = lap
    ds["gap"] = float(event.get("gap", 0.0)) if "gap" in event else ds["gap"]
    ds["traffic"] = 0.0 < ds["gap"] < TRAFFIC_ZONE

    scoring_requests = [
        {
            "session_key": event.get("session_key"),
            "driver": driver,
            "lap": lap,
            "tyre_age": ds["tyre_age"],
            "compound": ds["compound"],
            "stint": ds["stint"],
        }
    ]
    return scoring_requests


logger = logging.getLogger(__name__)


def main() -> None:
    """Consume lap-completed events from Kafka and emit scoring requests."""
    consumer = KafkaConsumer(
        "f1.lap-completed",
        bootstrap_servers=["kafka:9092"],
        auto_offset_reset="earliest",
        enable_auto_commit=True,
        group_id="f1-stream-processor",
        value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
    )
    state = RaceState()
    for message in consumer:
        event = message.value
        if not isinstance(event, dict):
            continue
        requests = process_event(state, event)
        if requests:
            logger.info("scoring requests: %s", requests)


if __name__ == "__main__":
    main()
