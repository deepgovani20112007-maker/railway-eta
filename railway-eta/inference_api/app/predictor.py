from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import lightgbm as lgb
import numpy as np

from .schemas import PredictRouteRequest, StopPrediction

GROUPS = {
    "preceding_train_gap_min": "Preceding Train Congestion",
    "weather_severity": "Weather",
    "prev_dwell_sched_min": "Extended Dwell",
    "hour": "Peak-Hour Load", "dow": "Peak-Hour Load", "is_peak": "Peak-Hour Load",
    "station_hour_hist_delay": "Historical Hotspot", "segment_hist_run_delta": "Historical Hotspot",
    "scheduled_segment_min": "Tight Segment Timing", "segment_km": "Tight Segment Timing",
    "sched_speed_kmh": "Tight Segment Timing", "station_seq": "Tight Segment Timing",
    "prev_delay_min": "Carry-over Delay",
}
WEATHER_LABEL = {1: "Weather: Rain", 2: "Weather: Fog", 3: "Weather: Severe"}
BIAS = "Baseline Drift"


def _utc_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


class EtaPredictor:
    def __init__(self, artifact_dir: Path):
        self.schema = json.loads((artifact_dir / "feature_schema.json").read_text(encoding="utf-8"))
        self.features: list[str] = self.schema["features"]
        self.peak_hours = set(self.schema["peak_hours"])
        self.tz = ZoneInfo(self.schema.get("timezone", "UTC"))
        self.hour_tab: dict[str, float] = self.schema["station_hour_hist_delay"]
        self.seg_tab: dict[str, float] = self.schema["segment_hist_run_delta"]
        self.model_version: str = self.schema["model_version"]
        self.metrics: dict[str, float] = self.schema.get("metrics", {})
        self.models = {n: lgb.Booster(model_file=str(artifact_dir / f"eta_model_{n}.txt")) for n in ("p50", "p10", "p90")}

    def _local(self, dt: datetime) -> datetime:
        return dt.replace(tzinfo=self.tz) if dt.tzinfo is None else dt.astimezone(self.tz)

    def _row(self, *, seq, km, seg_min, prev_dwell, prev_delay, weather, gap, sched, code) -> np.ndarray:
        local = self._local(sched)
        v = {
            "station_seq": seq, "segment_km": km, "scheduled_segment_min": seg_min,
            "sched_speed_kmh": km / seg_min * 60.0, "prev_dwell_sched_min": prev_dwell,
            "prev_delay_min": prev_delay, "weather_severity": weather, "preceding_train_gap_min": gap,
            "hour": local.hour, "dow": local.weekday(), "is_peak": int(local.hour in self.peak_hours),
            "station_hour_hist_delay": self.hour_tab.get(f"{code}|{local.hour}", np.nan),
            "segment_hist_run_delta": self.seg_tab.get(code, np.nan),
        }
        return np.array([[float(v[f]) for f in self.features]])

    def _group(self, contrib: np.ndarray) -> dict[str, float]:
        out: dict[str, float] = {}
        for name, val in zip(self.features, contrib[:-1]):
            out[GROUPS.get(name, name)] = out.get(GROUPS.get(name, name), 0.0) + float(val)
        out[BIAS] = float(contrib[-1])
        return {k: round(v, 3) for k, v in out.items()}

    @staticmethod
    def _driver(delta: float, grouped: dict[str, float], weather: int) -> str:
        if delta <= -0.3:
            return "Timetable Buffer Recovery"
        if abs(delta) < 0.3:
            return "Running to Schedule"
        pos = {k: v for k, v in grouped.items() if k != BIAS and v > 0}
        if not pos:
            return "Carry-over Delay"
        top = max(pos, key=pos.get)
        return WEATHER_LABEL.get(weather, "Weather") if top == "Weather" else top

    def predict_route(self, req: PredictRouteRequest) -> list[StopPrediction]:
        delays = {k: max(0.0, req.current_delay_min) for k in ("p50", "p10", "p90")}
        prev_dwell = req.current_station_scheduled_dwell_min
        out: list[StopPrediction] = []
        for stop in req.remaining_stops:
            deltas: dict[str, float] = {}
            grouped: dict[str, float] = {}
            for name, model in self.models.items():
                x = self._row(seq=stop.station_seq, km=stop.segment_km, seg_min=stop.scheduled_segment_min,
                              prev_dwell=prev_dwell, prev_delay=delays[name], weather=req.weather_severity,
                              gap=req.preceding_train_gap_min, sched=stop.scheduled_arrival_iso, code=stop.station_code)
                deltas[name] = float(model.predict(x)[0])
                if name == "p50":
                    grouped = self._group(model.predict(x, pred_contrib=True)[0])
                delays[name] = max(0.0, delays[name] + deltas[name])      # delay_i = max(0, delay_{i-1} + delta_i)
            p50 = delays["p50"]
            p10, p90 = min(delays["p10"], p50), max(delays["p90"], p50)    # enforce monotone bands
            out.append(StopPrediction(
                station_code=stop.station_code, station_seq=stop.station_seq,
                scheduled_arrival_iso=_utc_iso(self._local(stop.scheduled_arrival_iso)),
                eta_iso=_utc_iso(self._local(stop.scheduled_arrival_iso) + timedelta(minutes=p50)),
                predicted_delay_min=round(p50, 2), p10_delay_min=round(p10, 2), p90_delay_min=round(p90, 2),
                delta_delay_min=round(deltas["p50"], 3),
                primary_delay_driver=self._driver(deltas["p50"], grouped, req.weather_severity),
                contributions=grouped,
            ))
            prev_dwell = stop.scheduled_dwell_min
        return out
