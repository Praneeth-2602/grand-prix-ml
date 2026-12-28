"""Pydantic models for raw OpenF1 endpoints.

OpenF1 historical data is free from 2023 onward; year is validated accordingly.
"""

from pydantic import BaseModel, Field


class RawSession(BaseModel):
    session_key: int = Field(gt=0)
    year: int = Field(ge=2023)
    country_name: str
    session_name: str


class RawDriver(BaseModel):
    session_key: int = Field(gt=0)
    driver: str
    name: str
    team: str | None = None


class RawLap(BaseModel):
    session_key: int = Field(gt=0)
    driver: str
    lap_number: int = Field(gt=0)
    lap_time: float | None = None
