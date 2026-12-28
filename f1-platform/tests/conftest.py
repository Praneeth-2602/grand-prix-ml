"""Shared pytest fixtures for f1-platform tests."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest


@pytest.fixture
def lap_completed_event():
    """A minimal valid LapCompleted event dict."""
    return {
        "session_key": 202601,
        "driver": "VER",
        "lap": 5,
        "lap_time": 92.5,
        "sectors": [28.1, 31.2, 33.2],
        "compound": "SOFT",
        "tyre_age": 12,
        "pit_in": False,
        "pit_out": False,
    }
