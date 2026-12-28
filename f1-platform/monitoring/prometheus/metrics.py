"""Prometheus metrics for the f1-platform MLOps layer (M4 Task 14)."""

from __future__ import annotations

from prometheus_client import Counter, Gauge, Histogram


PREDICTION_LATENCY = Histogram(
    "f1_prediction_latency_ms",
    "Tyre prediction latency in milliseconds",
    buckets=(10, 25, 50, 100, 200, 500),
)

PREDICTIONS_TOTAL = Counter(
    "f1_predictions_total",
    "Total number of tyre predictions served",
    ["model_version"],
)

DRIFT_DETECTED = Gauge(
    "f1_drift_detected",
    "Drift flag (1 = drift detected, 0 = no drift)",
    ["feature"],
)

CONSUMER_LAG = Gauge(
    "f1_kafka_consumer_lag",
    "Kafka consumer lag in messages",
    ["topic", "partition"],
)

ROLLING_MAE = Gauge(
    "f1_rolling_mae",
    "Rolling mean absolute error of predicted vs actual lap time",
    ["model_version"],
)

MODEL_PROMOTIONS = Counter(
    "f1_model_promotions_total",
    "Total model promotions through registry stages",
    ["from_stage", "to_stage"],
)

MODEL_ROLLBACKS = Counter(
    "f1_model_rollbacks_total",
    "Total model rollbacks",
    ["version"],
)
