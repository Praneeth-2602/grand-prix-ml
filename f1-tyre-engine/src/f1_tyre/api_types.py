"""Core API types: LapContext, Prediction, Curve."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence


@dataclass(frozen=True)
class LapContext:
    """Context for one racing lap (clean-air target after filtering)."""

    circuit: str
    year: int
    driver: str
    team: str | None = None
    track_temp: float | None = None
    air_temp: float | None = None
    humidity: float | None = None
    laps_remaining: int | None = None
    gap_ahead: float | None = None
    in_traffic: bool = False
    track_status: str | None = None


@dataclass(frozen=True)
class Prediction:
    """Expected clean-air lap time with uncertainty and model version."""

    mean: float  # seconds, relative to fresh tyres at this circuit
    lower: float
    upper: float
    model_version: str


@dataclass(frozen=True)
class Curve:
    """Degradation curve over a range of tyre ages."""

    compound: str
    ages: list[int]
    mean: list[float]
    lower: list[float]
    upper: list[float]
