"""Data validation for training rows (M5 Task 1).

Validates spec section 4.1 training rows with Pandera before any model is
fit, so bad data never reaches training.
"""

from __future__ import annotations

import os
import pandas as pd

os.environ.setdefault("DISABLE_PANDERA_IMPORT_WARNING", "True")

import pandera.pandas as pa
from pandera import Check, Column, DataFrameSchema

# One row per racing lap per driver (spec section 4.1).
TRAINING_ROW_SCHEMA = DataFrameSchema(
    {
        "lap_time": Column(pa.Float, Check.gt(0.0)),
        "tyre_age": Column(pa.Int, Check.ge(0)),
        "compound": Column(pa.String),
        "lap_number": Column(pa.Int, Check.ge(1)),
        "laps_remaining": Column(pa.Int, Check.ge(0)),
        "track_temp": Column(pa.Float),
        "air_temp": Column(pa.Float),
        "humidity": Column(pa.Float, Check.between(0.0, 100.0)),
        "circuit": Column(pa.String),
        "year": Column(pa.Int),
        "team": Column(pa.String),
        "driver": Column(pa.String),
        "gap_ahead": Column(pa.Float),
        "in_traffic": Column(pa.Bool),
        "track_status": Column(pa.String),
    },
    coerce=True,
    strict=False,
)


def validate_training_df(df: pd.DataFrame) -> pd.DataFrame:
    """Validate training rows and return the (possibly coerced) frame.

    Raises `pandera.errors.SchemaError` when rows violate the schema
    (missing target, negative lap time, humidity outside 0-100, ...).
    """
    return TRAINING_ROW_SCHEMA.validate(df)
