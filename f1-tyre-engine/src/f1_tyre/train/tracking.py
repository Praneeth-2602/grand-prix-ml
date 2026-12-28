"""File-based run tracking — a reliable replacement for mlflow/sqlite.

Writes one JSON record per run under ``artifacts_dir/runs/<run_id>.json`` and
persists the fitted LightGBM booster under ``artifacts_dir/models/``. A
``<model_name>_latest.txt`` copy always points at the most recent version of
each model, so the "registry" is just a directory of files — no database,
no server, no segfault-prone backend.

Everything here is plain file I/O, so training never crashes because the
tracking backend is flaky.
"""

from __future__ import annotations

import json
import os
import shutil
import uuid
from datetime import datetime, timezone


class RunTracker:
    """File-backed run tracker with a tiny model "registry".

    Each registered model persists its mean/lower/upper LightGBM boosters
    plus a small meta JSON (feature columns and categorical categories) so a
    served model can be reconstructed without a database.
    """

    def __init__(self, artifacts_dir: str = "artifacts"):
        self.artifacts_dir = artifacts_dir
        self.runs_dir = os.path.join(artifacts_dir, "runs")
        self.models_dir = os.path.join(artifacts_dir, "models")
        os.makedirs(self.runs_dir, exist_ok=True)
        os.makedirs(self.models_dir, exist_ok=True)

    def start_run(self, params: dict) -> str:
        """Begin a run, write its params, and return the run id."""
        run_id = str(uuid.uuid4())
        record = {
            "run_id": run_id,
            "started_at": _now(),
            "params": params,
            "status": "running",
        }
        self._write(run_id, record)
        return run_id

    def log_metrics(self, run_id: str, metrics: dict) -> None:
        record = self._read(run_id)
        record["metrics"] = metrics
        record["updated_at"] = _now()
        self._write(run_id, record)

    def log_model(self, run_id: str, model, model_name: str) -> str:
        """Persist the fitted LightGBM model (mean/lower/upper boosters + meta).

        Returns a model version. Refreshes the ``_latest`` copies so the
        registry's "production" stage is the most recent run.
        """
        from ..models.lightgbm import CATEGORICAL_COLUMNS, FEATURE_COLUMNS

        model_version = str(uuid.uuid4())[:8]
        suffixes = {
            "mean": model.model_.booster_,
            "lower": model.lower_model_.booster_,
            "upper": model.upper_model_.booster_,
        }
        paths = {}
        for key, booster in suffixes.items():
            path = os.path.join(self.models_dir, f"{model_name}_v{model_version}_{key}.txt")
            booster.save_model(path)
            latest_path = os.path.join(self.models_dir, f"{model_name}_latest_{key}.txt")
            if os.path.exists(latest_path) or os.path.islink(latest_path):
                os.remove(latest_path)
            shutil.copy(path, latest_path)
            paths[key] = path

        meta = {
            "model_name": model_name,
            "model_version": model_version,
            "run_id": run_id,
            "feature_columns": list(FEATURE_COLUMNS),
            "categorical_columns": list(CATEGORICAL_COLUMNS),
            "cat_categories": {
                c: [str(v) for v in model._cat_categories_.get(c, [])]
                for c in CATEGORICAL_COLUMNS
            },
            "fuel_effect_per_lap": float(getattr(model, "fuel_effect_per_lap", 0.0)),
        }
        meta_path = os.path.join(self.models_dir, f"{model_name}_v{model_version}.meta.json")
        latest_meta_path = os.path.join(self.models_dir, f"{model_name}_latest.meta.json")
        with open(meta_path, "w") as f:
            json.dump(meta, f, indent=2)
        shutil.copy(meta_path, latest_meta_path)

        record = self._read(run_id)
        record.update(
            {
                "model_path": paths["mean"],
                "model_name": model_name,
                "model_version": model_version,
                "latest_model_path": paths["mean"],
                "meta_path": meta_path,
            }
        )
        self._write(run_id, record)
        return model_version

    def log_model_staging(self, run_id: str, model, model_name: str) -> str:
        """Persist the fitted LightGBM model to the ``staging`` stage.

        Saves mean/lower/upper boosters plus meta JSON with ``_staging_``
        copies, so ``load_tyre_model(stage="staging")`` can reconstruct it.
        """
        from ..models.lightgbm import CATEGORICAL_COLUMNS, FEATURE_COLUMNS

        model_version = str(uuid.uuid4())[:8]
        suffixes = {
            "mean": model.model_.booster_,
            "lower": model.lower_model_.booster_,
            "upper": model.upper_model_.booster_,
        }
        paths = {}
        for key, booster in suffixes.items():
            path = os.path.join(self.models_dir, f"{model_name}_v{model_version}_{key}.txt")
            booster.save_model(path)
            staging_path = os.path.join(self.models_dir, f"{model_name}_staging_{key}.txt")
            if os.path.exists(staging_path) or os.path.islink(staging_path):
                os.remove(staging_path)
            shutil.copy(path, staging_path)
            paths[key] = path

        meta = {
            "model_name": model_name,
            "model_version": model_version,
            "run_id": run_id,
            "feature_columns": list(FEATURE_COLUMNS),
            "categorical_columns": list(CATEGORICAL_COLUMNS),
            "cat_categories": {
                c: [str(v) for v in model._cat_categories_.get(c, [])]
                for c in CATEGORICAL_COLUMNS
            },
            "fuel_effect_per_lap": float(getattr(model, "fuel_effect_per_lap", 0.0)),
        }
        meta_path = os.path.join(self.models_dir, f"{model_name}_v{model_version}.meta.json")
        staging_meta_path = os.path.join(self.models_dir, f"{model_name}_staging.meta.json")
        with open(meta_path, "w") as f:
            json.dump(meta, f, indent=2)
        shutil.copy(meta_path, staging_meta_path)

        record = self._read(run_id)
        record.update(
            {
                "staging_model_path": paths["mean"],
                "staging_model_version": model_version,
                "staging_meta_path": meta_path,
            }
        )
        self._write(run_id, record)
        return model_version

    def finish_run(self, run_id: str, status: str = "finished") -> None:
        record = self._read(run_id)
        record["status"] = status
        record["finished_at"] = _now()
        self._write(run_id, record)

    def latest_model_path(self, model_name: str, key: str = "mean") -> str | None:
        path = os.path.join(self.models_dir, f"{model_name}_latest_{key}.txt")
        return path if os.path.exists(path) else None

    def latest_meta_path(self, model_name: str) -> str | None:
        path = os.path.join(self.models_dir, f"{model_name}_latest.meta.json")
        return path if os.path.exists(path) else None

    def _write(self, run_id: str, record: dict) -> None:
        with open(os.path.join(self.runs_dir, f"{run_id}.json"), "w") as f:
            json.dump(record, f, indent=2)

    def _read(self, run_id: str) -> dict:
        with open(os.path.join(self.runs_dir, f"{run_id}.json")) as f:
            return json.load(f)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
