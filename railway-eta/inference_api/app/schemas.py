from __future__ import annotations

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

NonNeg = Annotated[float, Field(ge=0)]


class RemainingStop(BaseModel):
    model_config = ConfigDict(extra="forbid")
    station_code: str = Field(min_length=1, max_length=16)
    station_seq: int = Field(ge=1)
    scheduled_arrival_iso: datetime
    scheduled_segment_min: float = Field(gt=0, le=600, description="Scheduled running time from the previous station")
    segment_km: float = Field(gt=0, le=2000)
    scheduled_dwell_min: float = Field(default=2.0, ge=0, le=120, description="Planned dwell at THIS station")


class PredictRouteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    train_id: str = Field(min_length=1, max_length=32)
    current_station_seq: int = Field(ge=0)
    current_delay_min: float = Field(ge=-30, le=720)
    weather_severity: int = Field(ge=0, le=3, description="0 clear, 1 rain, 2 fog, 3 severe")
    preceding_train_gap_min: NonNeg = Field(le=240)
    current_station_scheduled_dwell_min: float = Field(default=2.0, ge=0, le=120)
    remaining_stops: list[RemainingStop] = Field(min_length=1, max_length=80)

    @field_validator("train_id")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @model_validator(mode="after")
    def _sequence_ok(self) -> "PredictRouteRequest":
        prev = self.current_station_seq
        for s in self.remaining_stops:
            if s.station_seq <= prev:
                raise ValueError("remaining_stops must have strictly increasing station_seq greater than current_station_seq")
            prev = s.station_seq
        return self


class StopPrediction(BaseModel):
    station_code: str
    station_seq: int
    scheduled_arrival_iso: str
    eta_iso: str
    predicted_delay_min: float
    p10_delay_min: float
    p90_delay_min: float
    delta_delay_min: float
    primary_delay_driver: str
    contributions: dict[str, float]


class PredictRouteResponse(BaseModel):
    train_id: str
    generated_at: str
    model_version: str
    stops: list[StopPrediction]


class HealthResponse(BaseModel):
    status: str
    model_version: str | None = None
    metrics: dict[str, float] | None = None
