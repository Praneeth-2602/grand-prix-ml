"""Compose configuration tests: platform services wired into compose.yaml (Task 5)."""

import yaml


def test_compose_has_platform_services():
    with open("compose.yaml") as f:
        compose = yaml.safe_load(f)
    services = compose["services"]
    assert "stream_processor" in services
    assert "prediction_service" in services
    assert "platform_api" in services


def test_compose_services_depend_on_kafka():
    with open("compose.yaml") as f:
        compose = yaml.safe_load(f)
    services = compose["services"]
    for svc in ("stream_processor", "prediction_service", "platform_api"):
        deps = services[svc].get("depends_on", [])
        assert "kafka" in deps, f"{svc} must depend on kafka"
