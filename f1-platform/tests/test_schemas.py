"""Schema validation tests for shared event schemas (Task 1)."""

from f1_platform.schemas import LapCompleted


def test_lap_completed_schema_validates():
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
    e = LapCompleted.model_validate(event)
    assert e.session_key == 202601
    assert e.driver == "VER"
    assert e.lap == 5
    assert e.compound == "SOFT"
    assert e.tyre_age == 12
