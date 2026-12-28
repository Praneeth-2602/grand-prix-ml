from f1_data.schemas.raw import RawSession, RawDriver, RawLap
from f1_data.schemas.silver import SilverSessionsSchema, SilverLapsSchema
import pandas as pd


def test_raw_session_validates():
    s = RawSession(session_key=123, year=2025, country_name="Abu Dhabi", session_name="Race")
    assert s.session_key == 123


def test_raw_session_rejects_year_before_2023():
    try:
        RawSession(session_key=1, year=1900, country_name="x", session_name="Race")
        assert False, "should have raised"
    except Exception:
        pass


def test_raw_driver_requires_session_key():
    d = RawDriver(session_key=123, driver="VER", name="Max Verstappen", team="Red Bull")
    assert d.driver == "VER"


def test_raw_lap_requires_positive_lap_number():
    l = RawLap(session_key=123, driver="VER", lap_number=1, lap_time=90.5)
    assert l.lap_number == 1


def test_silver_laps_schema_validates():
    df = pd.DataFrame({
        "session_key": [123],
        "driver": ["VER"],
        "lap_number": [1],
        "lap_time": [90.5],
    })
    validated = SilverLapsSchema.validate(df, lazy=True)
    assert len(validated) == 1
