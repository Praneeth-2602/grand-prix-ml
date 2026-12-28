"""features — filtering, fuel correction, feature builders (shared train and serve).

Training row (one per racing lap per driver):
lap_time (target), tyre_age, compound, lap_number, laps_remaining,
track_temp, air_temp, humidity, circuit, year, team, driver, gap_ahead,
in_traffic, track_status.
Lap 1, in-/out-laps, SC/VSC/red flag, wet and traffic-affected laps are
excluded or flagged; removed counts are logged per rule per dataset build.
"""

from .fuel import estimate_fuel_effect
from .filtering import filter_laps, FilterReport

__all__ = ["estimate_fuel_effect", "filter_laps", "FilterReport"]
