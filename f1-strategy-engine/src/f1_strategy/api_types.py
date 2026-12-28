"""Core API types: RaceState, Strategy, SimConfig and results."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field


@dataclass(frozen=True)
class RaceState:
    """Full-field race state at a given lap, built from f1_data gold tables."""

    session_key: int
    lap: int
    total_laps: int
    drivers: list[str] = field(default_factory=list)
    positions: dict[str, int] = field(default_factory=dict)
    gaps: dict[str, float] = field(default_factory=dict)
    compounds: dict[str, str] = field(default_factory=dict)
    tyre_age: dict[str, int] = field(default_factory=dict)
    stint_start_lap: dict[str, int] = field(default_factory=dict)


@dataclass(frozen=True)
class Strategy:
    pit_laps: list[int]
    compounds: Sequence[str]


@dataclass(frozen=True)
class SimConfig:
    seed: int = 42
    n_simulations: int = 1000
    noise_scale: float = 0.1
    safety_car_hazard: float = 0.0
    safety_car_model: str = "constant"
    retirement_probability: float = 0.0


@dataclass(frozen=True)
class SimulationResult:
    strategy: Strategy
    finishing_distribution: dict[
        str, dict[int, float]
    ]  # driver -> position -> probability
    expected_position: dict[str, float]
    podium_probability: dict[str, float]
    points_probability: dict[str, float]
    time_breakdown: dict[
        str, dict[str, float]
    ]  # driver -> {tyre, traffic, pit_loss, safety_car}
    percentiles: dict[str, dict[str, float]] = field(default_factory=dict)
    simulator_version: str = "0.1.0"
    tyre_model_version: str | None = None
    data_version: str | None = None
    seed: int = 42


@dataclass(frozen=True)
class StrategySpace:
    """Candidate strategies for search: pit laps and compound sequences."""

    pit_laps: list[int]
    compounds: list[Sequence[str]]
    max_stops: int = 2


@dataclass(frozen=True)
class RankedStrategy:
    strategy: Strategy
    expected_position: float
    podium_probability: float
    points_probability: float
    seed: int


@dataclass(frozen=True)
class UndercutResult:
    chaser: str
    target: str
    probability_chaser_ahead: float
    fresh_tyre_advantage: float
    pit_loss: float
    per_lap_gain: float
    wait_laps: list[int]
    seed: int
