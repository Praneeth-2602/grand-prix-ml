"""FastAPI application for the TyreModel serving layer (M6).

Endpoints:
    POST   /v1/predict/lap      expected lap time with interval
    POST   /v1/predict/curve    degradation curve over a range of ages
    POST   /v1/predict/batch    many (context, age, compound) at once
    GET    /v1/model/info      version, dataset version, metrics, fuel effect
    GET    /v1/model/card       model card
    GET    /v1/health           health check
    GET    /v1/version          version and model version

The service loads the model by registry stage (default ``production``) and
supports pinning a version for shadow deployments. Every response includes
``model_version``.
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Any, Sequence

import lightgbm as lgb
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ..api_types import LapContext
from ..model import TyreModel

DEFAULT_MODEL_NAME = "f1-tyre-model"
DEFAULT_STAGE = "production"


# ---------------------------------------------------------------------------
# Fallback deterministic tyre model (used when no registered artifacts exist)
# ---------------------------------------------------------------------------


class _DefaultTyre:
    """Simple deterministic tyre model: mean = 90 + 0.1*age + compound offset."""

    fuel_effect_per_lap = 0.05
    model_version = "fallback-v1"

    _compound_offset = {"SOFT": 0.0, "MEDIUM": 0.5, "HARD": 1.0}

    def expected_lap_time(self, ctx: Any, age: int, compound: str) -> Any:
        base = 90.0 + 0.1 * int(age) + self._compound_offset.get(compound, 0.0)
        spread = 0.5 + 0.02 * int(age)
        return type(
            "Pred",
            (),
            {
                "mean": base,
                "lower": base - spread,
                "upper": base + spread,
                "model_version": self.model_version,
            },
        )()

    def expected_lap_times(self, batch):
        return [self.expected_lap_time(c, a, co) for c, a, co in batch]


DEFAULT_TYRE = _DefaultTyre()


# ---------------------------------------------------------------------------
# Request / response schemas
# ---------------------------------------------------------------------------


class LapContextIn(BaseModel):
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


class PredictLapRequest(BaseModel):
    context: LapContextIn
    tyre_age: int = Field(ge=0)
    compound: str = "SOFT"


class PredictLapResponse(BaseModel):
    mean: float
    lower: float
    upper: float
    model_version: str


class PredictCurveRequest(BaseModel):
    context: LapContextIn
    compound: str = "SOFT"
    ages: list[int] = Field(default_factory=lambda: list(range(1, 31)))


class PredictCurveResponse(BaseModel):
    compound: str
    ages: list[int]
    mean: list[float]
    lower: list[float]
    upper: list[float]
    model_version: str


class PredictBatchRequest(BaseModel):
    items: list[PredictLapRequest]


class PredictBatchResponse(BaseModel):
    predictions: list[PredictLapResponse]
    model_version: str


class ModelInfoResponse(BaseModel):
    version: str
    dataset_version: str | None = None
    metrics: dict | None = None
    fuel_effect_per_lap: float
    model_version: str


class ModelCardResponse(BaseModel):
    card: str
    model_version: str


class HealthResponse(BaseModel):
    status: str
    model_version: str


class VersionResponse(BaseModel):
    version: str
    model_version: str


# ---------------------------------------------------------------------------
# Model loading (file-based registry, no database)
# ---------------------------------------------------------------------------


def _ctx_from_in(ctx_in: LapContextIn) -> LapContext:
    return LapContext(
        circuit=ctx_in.circuit,
        year=ctx_in.year,
        driver=ctx_in.driver,
        team=ctx_in.team,
        track_temp=ctx_in.track_temp,
        air_temp=ctx_in.air_temp,
        humidity=ctx_in.humidity,
        laps_remaining=ctx_in.laps_remaining,
        gap_ahead=ctx_in.gap_ahead,
        in_traffic=ctx_in.in_traffic,
        track_status=ctx_in.track_status,
    )


def _registry_path(artifacts_dir: str, model_name: str, stage: str, key: str) -> str:
    """Resolve a registry artifact path for ``<model>_<stage>_<key>``.

    The "production" stage is the most recent run (the ``_latest`` copy).
    A pinned ``stage`` like ``v<version>`` resolves to the versioned file.
    """
    models_dir = os.path.join(artifacts_dir, "models")
    if stage == DEFAULT_STAGE:
        path = os.path.join(models_dir, f"{model_name}_latest_{key}.txt")
    elif stage.startswith("v"):
        path = os.path.join(models_dir, f"{model_name}_{stage}_{key}.txt")
    else:
        path = os.path.join(models_dir, f"{model_name}_{stage}_{key}.txt")
    return path


def load_tyre_model(
    artifacts_dir: str = "artifacts",
    model_name: str = DEFAULT_MODEL_NAME,
    stage: str = DEFAULT_STAGE,
) -> TyreModel | None:
    """Load a TyreModel from the file-based registry.

    Returns ``None`` when no registered model artifact exists for the stage.
    """
    meta_path = _registry_path(artifacts_dir, model_name, stage, "meta.json").replace(
        "_meta.json", "_latest.meta.json" if stage == DEFAULT_STAGE else f"{stage}.meta.json"
    )
    # Simplify: meta is stored as <name>_latest.meta.json or <name>_v<ver>.meta.json
    if stage == DEFAULT_STAGE:
        meta_path = os.path.join(artifacts_dir, "models", f"{model_name}_latest.meta.json")
    else:
        meta_path = os.path.join(artifacts_dir, "models", f"{model_name}_{stage}.meta.json")
    if not os.path.exists(meta_path):
        return None
    with open(meta_path) as f:
        meta = json.load(f)

    boosters: dict = {}
    for key in ("mean", "lower", "upper"):
        path = _registry_path(artifacts_dir, model_name, stage, key)
        if not os.path.exists(path):
            return None
        boosters[key] = lgb.Booster(model_file=path)

    return TyreModel(
        boosters=boosters,
        cat_categories=meta.get("cat_categories", {}),
        model_version=meta.get("model_version"),
        feature_columns=meta.get("feature_columns"),
        fuel_effect_per_lap=meta.get("fuel_effect_per_lap", 0.0),
    )


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------


def create_app(
    model: TyreModel | None = None,
    model_name: str = DEFAULT_MODEL_NAME,
    stage: str = DEFAULT_STAGE,
    artifacts_dir: str = "artifacts",
    version: str | None = None,
    dataset_version: str | None = None,
    metrics: dict | None = None,
    card: str | None = None,
) -> FastAPI:
    """Create the FastAPI app.

    When ``model`` is not given it is loaded from the file-based registry at
    ``artifacts_dir/models`` by stage (default ``production``).
    """
    if model is None:
        model = load_tyre_model(artifacts_dir, model_name, stage) or DEFAULT_TYRE
    model_version = version or (model.model_version if model else "0.1.0")
    fuel_effect = model.fuel_effect_per_lap if model else 0.0

    app = FastAPI(title="F1 Tyre Engine API", version="v1")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @app.get("/v1/health", response_model=HealthResponse, tags=["model"])
    def health() -> HealthResponse:
        return HealthResponse(status="ok", model_version=model_version)

    @app.get("/v1/version", response_model=VersionResponse, tags=["model"])
    def version_endpoint() -> VersionResponse:
        return VersionResponse(version="0.1.0", model_version=model_version)

    @app.get("/v1/model/info", response_model=ModelInfoResponse, tags=["model"])
    def model_info() -> ModelInfoResponse:
        return ModelInfoResponse(
            version="0.1.0",
            dataset_version=dataset_version,
            metrics=metrics,
            fuel_effect_per_lap=fuel_effect,
            model_version=model_version,
        )

    @app.get("/v1/model/card", response_model=ModelCardResponse, tags=["model"])
    def model_card() -> ModelCardResponse:
        return ModelCardResponse(card=card or "(no model card available)", model_version=model_version)

    @app.post("/v1/predict/lap", response_model=PredictLapResponse, tags=["predict"])
    def predict_lap(req: PredictLapRequest) -> PredictLapResponse:
        if model is None:
            raise HTTPException(status_code=503, detail="model not loaded")
        ctx = _ctx_from_in(req.context)
        pred = model.expected_lap_time(ctx, req.tyre_age, req.compound)
        return PredictLapResponse(
            mean=pred.mean,
            lower=pred.lower,
            upper=pred.upper,
            model_version=pred.model_version,
        )

    @app.post("/v1/predict/curve", response_model=PredictCurveResponse, tags=["predict"])
    def predict_curve(req: PredictCurveRequest) -> PredictCurveResponse:
        if model is None:
            raise HTTPException(status_code=503, detail="model not loaded")
        ctx = _ctx_from_in(req.context)
        curve = model.degradation_curve(ctx, req.compound, req.ages)
        return PredictCurveResponse(
            compound=curve.compound,
            ages=curve.ages,
            mean=curve.mean,
            lower=curve.lower,
            upper=curve.upper,
            model_version=model_version,
        )

    @app.post("/v1/predict/batch", response_model=PredictBatchResponse, tags=["predict"])
    def predict_batch(req: PredictBatchRequest) -> PredictBatchResponse:
        if model is None:
            raise HTTPException(status_code=503, detail="model not loaded")
        batch: list[tuple[LapContext, int, str]] = [
            (_ctx_from_in(item.context), item.tyre_age, item.compound) for item in req.items
        ]
        preds = model.expected_lap_times(batch)
        return PredictBatchResponse(
            predictions=[
                PredictLapResponse(mean=p.mean, lower=p.lower, upper=p.upper, model_version=p.model_version)
                for p in preds
            ],
            model_version=model_version,
        )

    return app
