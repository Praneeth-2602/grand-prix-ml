"""Feature builders for tyre dataset construction (M1).

Shared by training and serving. Builds the training row described in spec
section 4.1: lap_time, tyre_age, compound, lap_number, laps_remaining,
track_temp, air_temp, humidity, circuit, year, team, driver, gap_ahead,
in_traffic, track_status.
"""

from __future__ import annotations

import pandas as pd


def compute_tyre_age(df: pd.DataFrame) -> pd.DataFrame:
    """Add a `tyre_age` column: laps since the start of the current stint.

    tyre_age = lap_number - stint_start_lap + 1, computed per driver so ages
    never leak across drivers. Returns a copy with the column appended;
    no rows are added or dropped.
    """
    df = df.copy()
    df["tyre_age"] = (
        df.groupby("driver", sort=False)["lap_number"]
        .transform(lambda s: s - df.loc[s.index, "stint_start_lap"] + 1)
    )
    return df
