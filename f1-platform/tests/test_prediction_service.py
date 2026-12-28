"""Prediction service tests: model loading and scoring (Task 3)."""

from services.prediction_service.main import PredictionService


def test_prediction_service_scores_lap():
    svc = PredictionService(model_version="test-v1")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    pred = svc.score_lap(features)
    assert pred["model_version"] == "test-v1"
    assert "expected_lap_time" in pred
    assert "degradation" in pred


def test_prediction_service_shadow_model():
    svc = PredictionService(model_version="prod-v1", shadow_version="candidate-v1")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live = svc.score_lap(features)
    shadow = svc.score_shadow(features)
    assert live["model_version"] == "prod-v1"
    assert shadow["model_version"] == "candidate-v1"
