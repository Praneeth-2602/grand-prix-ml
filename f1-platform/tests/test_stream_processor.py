"""Stream processor tests: per-driver race state and scoring requests (Task 2)."""

from services.stream_processor.main import RaceState, process_event


def test_stream_processor_tracks_driver_state():
    state = RaceState()
    event = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 5,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 12,
        "pit_in": False,
        "pit_out": False,
    }
    _requests = process_event(state, event)
    assert state.driver_state["VER"]["tyre_age"] == 12
    assert state.driver_state["VER"]["compound"] == "SOFT"
    assert state.driver_state["VER"]["lap"] == 5


def test_stream_processor_idempotent_on_duplicate_event():
    state = RaceState()
    event = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 5,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 12,
        "pit_in": False,
        "pit_out": False,
    }
    process_event(state, event)
    process_event(state, event)
    assert state.driver_state["VER"]["tyre_age"] == 12
    assert state.driver_state["VER"]["lap"] == 5
