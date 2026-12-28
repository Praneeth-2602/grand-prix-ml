"""Pandera schemas for silver tables."""

import pandera.pandas as pa

SilverSessionsSchema = pa.DataFrameSchema(
    {
        "session_key": pa.Column(int),
        "year": pa.Column(int),
        "country_name": pa.Column(str),
        "session_name": pa.Column(str),
    },
    coerce=True,
)

SilverLapsSchema = pa.DataFrameSchema(
    {
        "session_key": pa.Column(int),
        "driver": pa.Column(str),
        "lap_number": pa.Column(int),
        "lap_time": pa.Column(float, nullable=True),
    },
    coerce=True,
)

SilverDriversSchema = pa.DataFrameSchema(
    {
        "driver": pa.Column(str),
        "name": pa.Column(str),
        "team": pa.Column(str),
    },
    coerce=True,
)
