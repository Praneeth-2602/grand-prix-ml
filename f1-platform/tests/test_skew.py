"""Skew test: online features (RaceState) equal offline features (reference) for the same laps."""

from services.stream_processor.main import RaceState, process_event
from services.stream_processor.offline import compute_offline_features


def test_online_features_match_offline_reference():
    """Online per-driver features match the offline reference computation."""
    events = [
        {
            "session_key": 202601,
            "driver": "VER",
            "lap": 1,
            "lap_time": 92.5,
            "sectors": [28.1, 31.2, 33.2],
            "compound": "SOFT",
            "tyre_age": 1,
            "pit_in": False,
            "pit_out": False,
        },
        {
            "session_key": 202601,
            "driver": "VER",
            "lap": 2,
            "lap_time": 92.8,
            "sectors": [28.3, 31.4, 33.1],
            "compound": "SOFT",
            "tyre_age": 2,
            "pit_in": False,
            "pit_out": False,
        },
        {
            "session_key": 202601,
            "driver": "HAM",
            "lap": 1,
            "lap_time": 93.0,
            "sectors": [28.5, 31.5, 33.0],
            "compound": "MEDIUM",
            "tyre_age": 5,
            "pit_in": False,
            "pit_out": False,
        },
    ]
    state = RaceState()
    for ev in events:
        process_event(state, ev)

    offline = compute_offline_features(events)

    assert state.driver_state["VER"]["tyre_age"] == offline["VER"]["tyre_age"]
    assert state.driver_state["VER"]["compound"] == offline["VER"]["compound"]
    assert state.driver_state["VER"]["lap"] == offline["VER"]["lap"]
    assert state.driver_state["HAM"]["tyre_age"] == offline["HAM"]["tyre_age"]
    assert state.driver_state["HAM"]["compound"] == offline["HAM"]["compound"]
    assert state.driver_state["HAM"]["stint"] == offline["HAM"]["stint"]
