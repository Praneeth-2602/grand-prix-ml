"""Stream processor state tests: gap tracking, traffic detection, stint transitions (M2 Task 9)."""

from services.stream_processor.main import RaceState, process_event


def test_stint_transition_on_pit_out():
    """Pit out starts a new stint with fresh tyres and incremented stint."""
    state = RaceState()
    pit_in = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 10,
        "lap_time": 95.0,
        "sectors": [29.0, 32.0, 34.0],
        "compound": "SOFT",
        "tyre_age": 20,
        "pit_in": True,
        "pit_out": False,
    }
    pit_out = {
        "session_key": 202601,
        "driver": "VER",
        "lap": 11,
        "lap_time": 90.0,
        "sectors": [27.5, 30.8, 31.7],
        "compound": "HARD",
        "tyre_age": 1,
        "pit_in": False,
        "pit_out": True,
    }
    process_event(state, pit_in)
    process_event(state, pit_out)
    assert state.driver_state["VER"]["stint"] == 2
    assert state.driver_state["VER"]["compound"] == "HARD"
    assert state.driver_state["VER"]["tyre_age"] == 1


def test_traffic_detection_when_gap_below_zone():
    """A driver within TRAFFIC_ZONE of the car ahead is flagged in traffic."""
    state = RaceState()
    process_event(state, {
        "session_key": 202601, "driver": "VER", "lap": 5, "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2], "compound": "SOFT", "tyre_age": 5,
        "pit_in": False, "pit_out": False, "gap": 0.0,
    })
    process_event(state, {
        "session_key": 202601, "driver": "HAM", "lap": 5, "lap_time": 93.0,
        "sectors": [28.5, 31.5, 33.0], "compound": "SOFT", "tyre_age": 5,
        "pit_in": False, "pit_out": False, "gap": 0.5,
    })
    assert state.driver_state["HAM"]["traffic"] is True


def test_no_traffic_when_gap_above_zone():
    """A driver beyond TRAFFIC_ZONE is not flagged in traffic."""
    state = RaceState()
    process_event(state, {
        "session_key": 202601, "driver": "VER", "lap": 5, "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2], "compound": "SOFT", "tyre_age": 5,
        "pit_in": False, "pit_out": False, "gap": 0.0,
    })
    process_event(state, {
        "session_key": 202601, "driver": "HAM", "lap": 5, "lap_time": 94.0,
        "sectors": [29.0, 32.0, 34.0], "compound": "SOFT", "tyre_age": 5,
        "pit_in": False, "pit_out": False, "gap": 2.0,
    })
    assert state.driver_state["HAM"]["traffic"] is False
