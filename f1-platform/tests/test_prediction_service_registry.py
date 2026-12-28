"""Prediction service registry tests: MLflow model loading with stub fallback (M3 Task 10)."""

from services.prediction_service.main import PredictionService


def test_prediction_service_loads_model_from_registry():
    """PredictionService accepts model_name and stage, scores with resolved version."""
    svc = PredictionService(model_name="f1_tyre_production", stage="Production")
    assert svc.model_name == "f1_tyre_production"
    assert svc.stage == "Production"
    pred = svc.score_lap({"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5})
    assert pred["model_version"] is not None
    assert "expected_lap_time" in pred
    assert "degradation" in pred
    assert "latency_ms" in pred


def test_prediction_service_falls_back_to_stub_when_mlflow_unavailable():
    """When MLflow is unreachable, falls back to deterministic stub scoring."""
    svc = PredictionService(model_name="nonexistent-model", stage="Production")
    pred = svc.score_lap({"tyre_age": 5, "compound": "MEDIUM", "lap_time": 91.0})
    assert "expected_lap_time" in pred
    assert "degradation" in pred
    assert "model_version" in pred


def test_prediction_service_backward_compatible_model_version():
    """Existing model_version parameter still works."""
    svc = PredictionService(model_version="test-v1")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    pred = svc.score_lap(features)
    assert pred["model_version"] == "test-v1"
