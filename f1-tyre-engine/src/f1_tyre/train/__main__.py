"""CLI entry point: ``python -m f1_tyre.train --config ...`` (§3.2).

Runs one training run and prints the run id and PASS/FAIL verdict.
"""

from __future__ import annotations

import argparse
import sys

import pandas as pd

from .pipeline import run_training


def _make_df() -> pd.DataFrame:
    """Small synthetic dataset for demonstration training."""
    import numpy as np

    rng = np.random.default_rng(7)
    rows = []
    for year in (2024, 2025):
        for circuit in ("Abu Dhabi", "Monaco", "Silverstone", "Spa"):
            for driver, offset in (("VER", 0.0), ("HAM", 0.3), ("LEC", -0.1)):
                for age in range(1, 17):
                    lap_time = 90.0 + 0.1 * age**2 + offset + float(rng.normal(0.0, 0.05))
                    rows.append(
                        {
                            "lap_time": lap_time,
                            "tyre_age": age,
                            "compound": "SOFT",
                            "lap_number": age,
                            "laps_remaining": 60 - age,
                            "track_temp": 35.0,
                            "air_temp": 25.0,
                            "humidity": 40.0,
                            "circuit": circuit,
                            "year": year,
                            "team": "R",
                            "driver": driver,
                            "gap_ahead": 2.0,
                            "in_traffic": False,
                            "track_status": "Green",
                        }
                    )
    return pd.DataFrame(rows)


def _load_config(path: str | None) -> dict:
    if not path:
        return {}
    try:
        import yaml

        with open(path) as f:
            return yaml.safe_load(f) or {}
    except ImportError:
        # PyYAML not installed; config file cannot be parsed, use defaults.
        print(f"warning: PyYAML not installed, ignoring --config {path}", file=sys.stderr)
        return {}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="f1_tyre.train")
    parser.add_argument("--config", default=None, help="path to training config YAML")
    args = parser.parse_args(argv)

    config = _load_config(args.config)
    df = _make_df()
    result = run_training(df, config)
    print(f"run_id={result['run_id']} verdict={result['verdict']}")
    return 0 if result["verdict"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
