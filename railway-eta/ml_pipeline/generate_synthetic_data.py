"""Generate realistic multi-train, multi-station corridor logs (data/train_logs.csv).

Simulated effects: peak/off-peak congestion, hourly Markov weather (clear/rain/fog/severe),
preceding-train headway knock-on delays, realistic dwell times, timetable recovery buffers.
"""
from __future__ import annotations

import argparse
import json
import logging
from datetime import date, datetime, time, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
CORRIDOR_PATH = ROOT.parent / "shared" / "corridor.json"
DEFAULT_OUT = ROOT / "data" / "train_logs.csv"

BASE_SPEED_KMH = 80.0          # unconstrained running speed; the timetable carries ~12% buffer
MIN_HEADWAY_MIN = 3.0          # signalling block: min gap between consecutive arrivals
MIN_DWELL_MIN = 0.5
WEATHER_RUN_MULT = {0: 1.00, 1: 1.06, 2: 1.12, 3: 1.30}
WEATHER_TRANSITIONS = np.array([
    [0.940, 0.045, 0.012, 0.003],
    [0.180, 0.700, 0.100, 0.020],
    [0.150, 0.200, 0.600, 0.050],
    [0.100, 0.200, 0.300, 0.400],
])

log = logging.getLogger("generate")


def load_corridor() -> dict:
    return json.loads(CORRIDOR_PATH.read_text(encoding="utf-8"))


def is_peak(hour: int) -> bool:
    return 7 <= hour < 10 or 17 <= hour < 20


def build_daily_schedule() -> list[tuple[str, int]]:
    """(train_id, origin departure minute-of-day). Denser service in the peaks."""
    slots: list[int] = []
    slots += list(range(5 * 60, 6 * 60, 60))
    slots += list(range(6 * 60, 10 * 60, 20))
    slots += list(range(10 * 60, 17 * 60, 45))
    slots += list(range(17 * 60, 21 * 60, 20))
    slots += list(range(21 * 60, 23 * 60 + 1, 60))
    return [(f"WR{1001 + i}", m) for i, m in enumerate(sorted(set(slots)))]


def hourly_weather(rng: np.random.Generator, hours: int) -> np.ndarray:
    state = 0
    out = np.zeros(hours, dtype=int)
    for h in range(hours):
        state = int(rng.choice(4, p=WEATHER_TRANSITIONS[state]))
        out[h] = state
    return out


def simulate(days: int, seed: int, start: date) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    corridor = load_corridor()
    st = corridor["stations"]
    n = len(st)
    base_run = [0.0] + [st[i]["km_from_prev"] / BASE_SPEED_KMH * 60.0 for i in range(1, n)]
    schedule = build_daily_schedule()
    weather = hourly_weather(rng, (days + 2) * 24)
    rows: list[dict] = []

    for d in range(days):
        day = start + timedelta(days=d)
        midnight = datetime.combine(day, time())
        day_factor = float(rng.normal(1.0, 0.03))
        last_arr: list[datetime | None] = [None] * n
        last_dep: list[datetime | None] = [None] * n

        for train_id, origin_min in schedule:
            run_id = f"{day.isoformat()}_{train_id}"
            sched_arr = [midnight + timedelta(minutes=origin_min)]
            sched_dep = [sched_arr[0]]
            for i in range(1, n):
                arr = sched_dep[i - 1] + timedelta(minutes=st[i]["sched_run_min"])
                sched_arr.append(arr)
                sched_dep.append(arr + timedelta(minutes=st[i]["sched_dwell_min"]))

            peak0 = is_peak(sched_arr[0].hour)
            origin_delay = float(rng.exponential(1.0) + (rng.random() * 2.0 if peak0 else 0.0))
            dep = sched_dep[0] + timedelta(minutes=origin_delay)
            if last_dep[0] is not None and (dep - last_dep[0]).total_seconds() / 60 < MIN_HEADWAY_MIN:
                dep = last_dep[0] + timedelta(minutes=MIN_HEADWAY_MIN)
            origin_delay = (dep - sched_arr[0]).total_seconds() / 60
            gap = 60.0 if last_dep[0] is None else min(60.0, (dep - last_dep[0]).total_seconds() / 60)
            rows.append(dict(
                run_id=run_id, date=day.isoformat(), train_id=train_id, station_seq=0,
                station_code=st[0]["code"], scheduled_arrival=sched_arr[0].isoformat(),
                actual_arrival=dep.isoformat(), target_delay_min=round(origin_delay, 3),
                prev_delay_min=np.nan, scheduled_segment_min=0.0, prev_dwell_sched_min=0.0,
                segment_km=0.0, weather_severity=int(weather[d * 24 + dep.hour]),
                preceding_train_gap_min=round(gap, 3), actual_dwell_prev_min=0.0,
            ))
            last_arr[0], last_dep[0] = dep, dep
            prev_delay = origin_delay
            prev_dwell_actual = 0.0

            for i in range(1, n):
                w = int(weather[d * 24 + dep.hour])
                peak = is_peak(dep.hour)
                run_mult = WEATHER_RUN_MULT[w] * (1.10 if peak else 1.0) * day_factor
                knock_on = max(0.0, 6.0 - gap) * 0.35 if gap < 6.0 else 0.0   # closing up on the train ahead
                run = base_run[i] * run_mult * float(rng.lognormal(0.0, 0.05)) + knock_on
                if rng.random() < 0.006 * (1 + w):                              # incident / signal failure
                    run += float(rng.uniform(4, 18))
                arr = dep + timedelta(minutes=run)
                if last_arr[i] is not None:
                    arr = max(arr, last_arr[i] + timedelta(minutes=MIN_HEADWAY_MIN))
                arr = max(arr, sched_arr[i])                                    # drivers do not run early
                delay = (arr - sched_arr[i]).total_seconds() / 60

                rows.append(dict(
                    run_id=run_id, date=day.isoformat(), train_id=train_id, station_seq=i,
                    station_code=st[i]["code"], scheduled_arrival=sched_arr[i].isoformat(),
                    actual_arrival=arr.isoformat(), target_delay_min=round(delay, 3),
                    prev_delay_min=round(prev_delay, 3),
                    scheduled_segment_min=float(st[i]["sched_run_min"]),
                    prev_dwell_sched_min=float(st[i - 1]["sched_dwell_min"]),
                    segment_km=float(st[i]["km_from_prev"]), weather_severity=w,
                    preceding_train_gap_min=round(gap, 3),
                    actual_dwell_prev_min=round(prev_dwell_actual, 3),
                ))

                if i == n - 1:
                    last_arr[i], last_dep[i] = arr, arr
                    break
                sched_dwell = float(st[i]["sched_dwell_min"])
                recover = 0.6 * min(max(delay, 0.0), max(sched_dwell - MIN_DWELL_MIN, 0.0))
                dwell = max(MIN_DWELL_MIN, sched_dwell * (1.25 if peak else 1.0) + float(rng.exponential(0.25)) - recover)
                if rng.random() < 0.02:                                         # extended dwell (boarding/door fault)
                    dwell += float(rng.uniform(2, 6))
                new_dep = max(arr + timedelta(minutes=dwell), sched_dep[i])
                gap = 60.0 if last_dep[i] is None else min(60.0, (new_dep - last_dep[i]).total_seconds() / 60)
                last_arr[i], last_dep[i] = arr, new_dep
                dep, prev_delay, prev_dwell_actual = new_dep, delay, dwell

    return pd.DataFrame(rows)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--days", type=int, default=35)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--start", type=str, default="2026-10-01")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()
    if args.days < 30:
        raise SystemExit("--days must be >= 30")
    df = simulate(args.days, args.seed, date.fromisoformat(args.start))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.out, index=False)
    st = df[df.station_seq > 0]
    log.info("wrote %s rows (%s runs, %s trains) to %s", len(df), df.run_id.nunique(), df.train_id.nunique(), args.out)
    log.info("arrival delay: mean=%.2f p50=%.2f p90=%.2f max=%.1f min",
             st.target_delay_min.mean(), st.target_delay_min.median(),
             st.target_delay_min.quantile(0.9), st.target_delay_min.max())


if __name__ == "__main__":
    main()
