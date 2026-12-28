"""Prediction service shadow model tests: independent scoring, live path unaffected (M3 Task 11)."""

from services.prediction_service.main import PredictionService


def test_shadow_model_scores_independently():
    """Shadow model returns different model_version than live, both have latency_ms."""
    svc = PredictionService(
        model_name="prod", stage="Production",
        shadow_name="candidate", shadow_stage="Staging",
    )
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live = svc.score_lap(features)
    shadow = svc.score_shadow(features)
    assert live["model_version"] != shadow["model_version"]
    assert "latency_ms" in live and "latency_ms" in shadow


def test_shadow_does_not_affect_live_path():
    """Calling score_shadow does not change subsequent live scoring output."""
    svc = PredictionService(
        model_name="prod", stage="Production",
        shadow_name="candidate", shadow_stage="Staging",
    )
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live_before = svc.score_lap(features)
    svc.score_shadow(features)
    live_after = svc.score_lap(features)
    assert live_before == live_after


def test_shadow_with_direct_shadow_version():
    """Existing shadow_version parameter still works for shadow scoring."""
    svc = PredictionService(model_version="prod-v1", shadow_version="candidate-v1")
    features = {"tyre_age": 10, "compound": "SOFT", "lap_time": 92.5}
    live = svc.score_lap(features)
    shadow = svc.score_shadow(features)
    assert live["model_version"] == "prod-v1"
    assert shadow["model_version"] == "candidate-v1"
