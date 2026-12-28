"""Shared event schemas for the f1-platform MLOps layer.

Defines Pydantic models for all Kafka event types consumed and produced by
platform services. Schemas owned here: prediction and monitoring events.
Event schemas owned by f1-data-engine are mirrored for local validation.
"""

from __future__ import annotations

from pydantic import BaseModel


class LapCompleted(BaseModel):
    """A completed lap event published to ``f1.lap.completed``.

    Key: ``session:driver``. Contents: lap time, sectors, compound, tyre age,
    pit flags.
    """

    session_key: int
    driver: str
    lap: int
    lap_time: float
    sectors: list[float]
    compound: str
    tyre_age: int
    pit_in: bool = False
    pit_out: bool = False


class PositionUpdate(BaseModel):
    """Position and gap update published to ``f1.position``."""

    session_key: int
    driver: str
    position: int
    gap: float


class WeatherUpdate(BaseModel):
    """Weather update published to ``f1.weather``."""

    session_key: int
    track_temp: float
    air_temp: float
    rain: bool


class RaceControlEvent(BaseModel):
    """Race control event published to ``f1.race_control``."""

    session_key: int
    flag: str
    safety_car: bool = False
    virtual_safety_car: bool = False


class PitEvent(BaseModel):
    """Pit in/out event published to ``f1.pit``."""

    session_key: int
    driver: str
    pit_in: bool
    pit_out: bool
    lap: int


class TyrePrediction(BaseModel):
    """Tyre prediction published to ``f1.predictions.tyre``."""

    session_key: int
    driver: str
    lap: int
    expected_lap_time: float
    degradation: float
    model_version: str
    latency_ms: float


class MonitoringEvent(BaseModel):
    """Monitoring event published to ``f1.monitoring.events``."""

    session_key: int
    event_type: str
    severity: str
    message: str
    driver: str | None = None


class DLQEvent(BaseModel):
    """Dead-letter queue event published to ``f1.dlq``."""

    source_topic: str
    reason: str
    payload: dict
    offset: int
