"""RaceState builders from f1_data.

Builds a RaceState at lap L from a gold Parquet snapshot / `f1_data`
package: race state, historical pit stop times, historical safety car
events, overtaking history and pit lane loss.
"""

from __future__ import annotations

from .api_types import RaceState


def build_race_state(session_key: int, lap: int) -> RaceState:
    """Build RaceState for a session at lap L."""
    raise NotImplementedError
