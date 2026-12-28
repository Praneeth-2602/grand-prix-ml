"""Contract tests: event schema backward compatibility (Task 6)."""

from f1_platform.schemas import LapCompleted


def test_schema_backward_compatible():
    """Older events without optional fields should still validate."""
    old_event = {
        "session_key": 1,
        "driver": "VER",
        "lap": 1,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 1,
        "pit_in": False,
        "pit_out": False,
    }
    e = LapCompleted.model_validate(old_event)
    assert e is not None
    assert e.session_key == 1
    assert e.driver == "VER"


def test_schema_rejects_missing_required():
    """Missing required fields should raise a validation error."""
    import pydantic

    incomplete = {
        "session_key": 1,
        "driver": "VER",
        # missing lap, lap_time, etc.
    }
    try:
        LapCompleted.model_validate(incomplete)
        assert False, "should have raised ValidationError"
    except pydantic.ValidationError:
        pass
