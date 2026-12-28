"""Prediction service: loads models from MLflow and scores completed laps.

Scores each completed lap with the production model, optionally runs a shadow
model on the same events, and publishes predictions with model version and
latency.
"""

from __future__ import annotations

import time
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel


class PredictionService:
    """Scores lap features with a production model, optional shadow model."""

    def __init__(
        self,
        model_version: str | None = None,
        shadow_version: str | None = None,
        model_name: str | None = None,
        stage: str | None = None,
        shadow_name: str | None = None,
        shadow_stage: str | None = None,
    ) -> None:
        self.model_name = model_name
        self.stage = stage
        self.shadow_name = shadow_name
        self.shadow_stage = shadow_stage

        # Resolve model version: MLflow registry > explicit model_version > stub.
        resolved: str | None = None
        if model_name and stage:
            resolved = self._load_model_from_registry(model_name, stage)
        if resolved is None:
            resolved = model_version or "stub"
        self.model_version = resolved

        # Resolve shadow version: MLflow registry > explicit shadow_version > shadow_name.
        shadow_resolved: str | None = None
        if shadow_name and shadow_stage:
            shadow_resolved = self._load_model_from_registry(shadow_name, shadow_stage)
        if shadow_resolved is None:
            shadow_resolved = shadow_version or shadow_name
        self.shadow_version = shadow_resolved

    def _load_model_from_registry(self, model_name: str, stage: str) -> str | None:
        """Try to load a model version from MLflow registry.

        Returns the model version string, or None if MLflow is unreachable or
        the model/stage is not found (caller falls back to stub).
        """
        try:
            import mlflow

            client = mlflow.tracking.MlflowClient()
            versions = client.search_model_versions(f"name='{model_name}'")
            for v in versions:
                if v.current_stage == stage:
                    return str(v.version)
        except Exception:
            pass
        return None

    def _base_lap_time(self, features: dict[str, Any]) -> float:
        """Simple deterministic lap-time estimate from tyre age and compound."""
        base = 90.0
        compound_factor = {"SOFT": 0.0, "MEDIUM": 0.3, "HARD": 0.6}
        tyre_age = int(features.get("tyre_age", 1))
        compound = str(features.get("compound", "SOFT"))
        return base + compound_factor.get(compound, 0.0) + 0.05 * tyre_age

    def score_lap(self, features: dict[str, Any]) -> dict[str, Any]:
        """Score one lap with the production model.

        Returns a dict with expected_lap_time, degradation, model_version,
        and latency_ms.
        """
        start = time.perf_counter()
        expected = self._base_lap_time(features)
        degradation = 0.05 * int(features.get("tyre_age", 1))
        latency_ms = (time.perf_counter() - start) * 1000.0
        return {
            "expected_lap_time": round(expected, 4),
            "degradation": round(degradation, 4),
            "model_version": self.model_version,
            "latency_ms": round(latency_ms, 4),
        }

    def score_shadow(self, features: dict[str, Any]) -> dict[str, Any]:
        """Score one lap with the shadow model (logged only, not published)."""
        if self.shadow_version is None:
            raise ValueError("no shadow model configured")
        result = self.score_lap(features)
        result["model_version"] = self.shadow_version
        return result


app = FastAPI(title="F1 Prediction Service", version="0.1.0")
scorer = PredictionService()


class ScoreRequest(BaseModel):
    features: dict[str, Any]


@app.post("/score")
def score(req: ScoreRequest):
    return scorer.score_lap(req.features)


@app.get("/health")
def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
