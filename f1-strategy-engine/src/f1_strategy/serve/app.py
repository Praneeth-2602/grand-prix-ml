"""FastAPI v1 application (spec section 8).

Endpoints:
  GET    /v1/health        - health check
  GET    /v1/version       - version metadata
  GET    /v1/assumptions   - simulator assumptions / default config
  POST   /v1/simulate      - run one strategy over n simulations
  POST   /v1/search        - grid search over a strategy space (async job)
  GET    /v1/jobs/{id}     - poll a search job for progress/results
  POST   /v1/undercut      - undercut estimator
  GET    /v1/backtests     - list backtest runs (empty until M5)
  GET    /v1/backtests/{run_id} - get a backtest run (empty until M5)

Every JSON response carries ``simulator_version``, ``tyre_model_version``,
``data_version`` and ``seed``.
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

from ..api_types import (
    RaceState,
    SimConfig,
    SimulationResult,
    Strategy,
    StrategySpace,
)
from ..core.simulator import simulate
from ..strategy.search import search
from ..undercut import undercut
from .jobs import JobStore

SIMULATOR_VERSION = "0.1.0"
DATA_VERSION = None


# ---------------------------------------------------------------------------
# Default tyre model (stand-in for f1_tyre.TyreModel until Engine 2 is wired in)
# ---------------------------------------------------------------------------
class _DefaultTyre:
    """Simple deterministic tyre model: mean = 90 + 0.1*age, no fuel effect."""

    fuel_effect_per_lap = 0.05
    model_version = "default-tyre-v1"

    def expected_lap_time(self, ctx: Any, age: int, compound: str) -> Any:
        base = 90.0 + 0.1 * int(age)
        return type(
            "Pred",
            (),
            {
                "mean": base,
                "lower": base,
                "upper": base,
                "model_version": self.model_version,
            },
        )()


DEFAULT_TYRE = _DefaultTyre()


# ---------------------------------------------------------------------------
# Pydantic request/response models
# ---------------------------------------------------------------------------
class RaceStateIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    session_key: int
    lap: int
    total_laps: int
    drivers: list[str]
    positions: dict[str, int]
    gaps: dict[str, float]
    compounds: dict[str, str]
    tyre_age: dict[str, int]
    stint_start_lap: dict[str, int]


class StrategyIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pit_laps: list[int]
    compounds: list[str]


class SimConfigIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    seed: int = 42
    n_simulations: int = 1000
    noise_scale: float = 0.1
    safety_car_hazard: float = 0.0
    safety_car_model: str = "constant"
    retirement_probability: float = 0.0


class StrategySpaceIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pit_laps: list[int]
    compounds: list[list[str]]
    max_stops: int = 2


class SimulateIn(BaseModel):
    state: RaceStateIn
    strategy: StrategyIn
    n: int
    seed: int
    config: SimConfigIn
    target_driver: str | None = None


class SearchIn(BaseModel):
    state: RaceStateIn
    driver: str
    space: StrategySpaceIn
    n: int
    seed: int
    config: SimConfigIn


class UndercutIn(BaseModel):
    state: RaceStateIn
    chaser: str
    target: str
    wait_laps: list[int]
    n: int
    seed: int
    config: SimConfigIn


class SimulationResultOut(BaseModel):
    strategy: StrategyIn
    finishing_distribution: dict[str, dict[int, float]]
    expected_position: dict[str, float]
    podium_probability: dict[str, float]
    points_probability: dict[str, float]
    percentiles: dict[str, dict[str, float]]
    time_breakdown: dict[str, dict[str, float]]
    simulator_version: str
    tyre_model_version: str | None
    data_version: str | None
    seed: int


class RankedStrategyOut(BaseModel):
    strategy: StrategyIn
    expected_position: float
    podium_probability: float
    points_probability: float
    seed: int


class SearchOut(BaseModel):
    job_id: str


class UndercutResultOut(BaseModel):
    chaser: str
    target: str
    probability_chaser_ahead: float
    fresh_tyre_advantage: float
    pit_loss: float
    per_lap_gain: float
    wait_laps: list[int]
    seed: int


class JobOut(BaseModel):
    id: str
    status: str
    progress: float
    result: Any = None
    error: str | None = None


class HealthOut(BaseModel):
    status: str
    simulator_version: str
    tyre_model_version: str | None
    data_version: str | None


class VersionOut(BaseModel):
    simulator_version: str
    tyre_model_version: str | None
    data_version: str | None
    seed: int


class AssumptionsOut(BaseModel):
    simulator_version: str
    tyre_model_version: str | None
    data_version: str | None
    traffic_zone: float
    pit_loss_seconds: float
    sc_lap_time_factor: float
    sc_pit_loss_factor: float


# ---------------------------------------------------------------------------
# Conversion helpers
# ---------------------------------------------------------------------------
def _state_in_to_dataclass(s: RaceStateIn) -> RaceState:
    return RaceState(
        session_key=s.session_key,
        lap=s.lap,
        total_laps=s.total_laps,
        drivers=list(s.drivers),
        positions=dict(s.positions),
        gaps=dict(s.gaps),
        compounds=dict(s.compounds),
        tyre_age=dict(s.tyre_age),
        stint_start_lap=dict(s.stint_start_lap),
    )


def _strategy_in_to_dataclass(s: StrategyIn) -> Strategy:
    return Strategy(pit_laps=list(s.pit_laps), compounds=tuple(s.compounds))


def _config_in_to_dataclass(c: SimConfigIn) -> SimConfig:
    return SimConfig(
        seed=c.seed,
        n_simulations=c.n_simulations,
        noise_scale=c.noise_scale,
        safety_car_hazard=c.safety_car_hazard,
        safety_car_model=c.safety_car_model,
        retirement_probability=c.retirement_probability,
    )


def _space_in_to_dataclass(s: StrategySpaceIn) -> StrategySpace:
    return StrategySpace(
        pit_laps=list(s.pit_laps),
        compounds=[tuple(c) for c in s.compounds],
        max_stops=s.max_stops,
    )


def _result_out(result: SimulationResult) -> SimulationResultOut:
    return SimulationResultOut(
        strategy=StrategyIn(
            pit_laps=list(result.strategy.pit_laps),
            compounds=list(result.strategy.compounds),
        ),
        finishing_distribution={
            d: {int(p): float(prob) for p, prob in dist.items()}
            for d, dist in result.finishing_distribution.items()
        },
        expected_position={d: float(v) for d, v in result.expected_position.items()},
        podium_probability={d: float(v) for d, v in result.podium_probability.items()},
        points_probability={d: float(v) for d, v in result.points_probability.items()},
        percentiles={
            d: {k: float(v) for k, v in pct.items()}
            for d, pct in result.percentiles.items()
        },
        time_breakdown={
            d: {k: float(v) for k, v in b.items()}
            for d, b in result.time_breakdown.items()
        },
        simulator_version=result.simulator_version,
        tyre_model_version=result.tyre_model_version,
        data_version=result.data_version,
        seed=result.seed,
    )


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------
def create_app() -> FastAPI:
    app = FastAPI(title="F1 Strategy Engine API", version="v1")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
    jobs = JobStore()

    @app.get("/v1/health", response_model=HealthOut)
    def health() -> HealthOut:
        return HealthOut(
            status="ok",
            simulator_version=SIMULATOR_VERSION,
            tyre_model_version=DEFAULT_TYRE.model_version,
            data_version=DATA_VERSION,
        )

    @app.get("/v1/version", response_model=VersionOut)
    def version() -> VersionOut:
        return VersionOut(
            simulator_version=SIMULATOR_VERSION,
            tyre_model_version=DEFAULT_TYRE.model_version,
            data_version=DATA_VERSION,
            seed=42,
        )

    @app.get("/v1/assumptions", response_model=AssumptionsOut)
    def assumptions() -> AssumptionsOut:
        from ..core.simulator import (
            SC_LAP_TIME_FACTOR,
            SC_PIT_LOSS_FACTOR,
            TRAFFIC_ZONE,
            _pit_loss,
        )

        return AssumptionsOut(
            simulator_version=SIMULATOR_VERSION,
            tyre_model_version=DEFAULT_TYRE.model_version,
            data_version=DATA_VERSION,
            traffic_zone=TRAFFIC_ZONE,
            pit_loss_seconds=float(_pit_loss()),
            sc_lap_time_factor=float(SC_LAP_TIME_FACTOR),
            sc_pit_loss_factor=float(SC_PIT_LOSS_FACTOR),
        )

    @app.post("/v1/simulate", response_model=SimulationResultOut)
    def simulate_endpoint(body: SimulateIn) -> SimulationResultOut:
        state = _state_in_to_dataclass(body.state)
        strategy = _strategy_in_to_dataclass(body.strategy)
        config = _config_in_to_dataclass(body.config)
        result = simulate(
            state,
            [strategy],
            n=body.n,
            seed=body.seed,
            config=config,
            tyre=DEFAULT_TYRE,
            target_driver=body.target_driver,
        )
        return _result_out(result)

    @app.post("/v1/search", response_model=SearchOut)
    def search_endpoint(body: SearchIn) -> SearchOut:
        state = _state_in_to_dataclass(body.state)
        space = _space_in_to_dataclass(body.space)
        config = _config_in_to_dataclass(body.config)

        def _run() -> list[dict[str, Any]]:
            ranked = search(
                state,
                body.driver,
                space,
                n=body.n,
                seed=body.seed,
                config=config,
                tyre=DEFAULT_TYRE,
            )
            return [
                {
                    "strategy": {
                        "pit_laps": list(r.strategy.pit_laps),
                        "compounds": list(r.strategy.compounds),
                    },
                    "expected_position": float(r.expected_position),
                    "podium_probability": float(r.podium_probability),
                    "points_probability": float(r.points_probability),
                    "seed": int(r.seed),
                }
                for r in ranked
            ]

        job = jobs.create()
        jobs.run(job.id, _run)
        return SearchOut(job_id=job.id)

    @app.get("/v1/jobs/{job_id}", response_model=JobOut)
    def job_get(job_id: str) -> JobOut:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="job not found")
        snap = job.snapshot()
        return JobOut(
            id=snap["id"],
            status=snap["status"],
            progress=float(snap["progress"]),
            result=snap["result"],
            error=snap["error"],
        )

    @app.post("/v1/undercut", response_model=UndercutResultOut)
    def undercut_endpoint(body: UndercutIn) -> UndercutResultOut:
        state = _state_in_to_dataclass(body.state)
        config = _config_in_to_dataclass(body.config)
        result = undercut(
            state,
            body.chaser,
            body.target,
            body.wait_laps,
            n=body.n,
            seed=body.seed,
            config=config,
            tyre=DEFAULT_TYRE,
        )
        return UndercutResultOut(
            chaser=result.chaser,
            target=result.target,
            probability_chaser_ahead=result.probability_chaser_ahead,
            fresh_tyre_advantage=result.fresh_tyre_advantage,
            pit_loss=result.pit_loss,
            per_lap_gain=result.per_lap_gain,
            wait_laps=result.wait_laps,
            seed=result.seed,
        )

    @app.get("/v1/backtests", response_model=list[dict[str, Any]])
    def backtests_list() -> list[dict[str, Any]]:
        # M5: backtest harness populates this.
        return []

    @app.get("/v1/backtests/{run_id}")
    def backtest_get(run_id: str) -> dict[str, Any]:
        # M5: backtest harness populates this.
        raise HTTPException(status_code=404, detail="backtest run not found")

    return app
