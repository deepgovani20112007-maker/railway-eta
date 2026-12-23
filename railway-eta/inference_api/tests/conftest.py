import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.main import create_app  # noqa: E402

FEATURES = [
    "station_seq", "segment_km", "scheduled_segment_min", "sched_speed_kmh", "prev_dwell_sched_min",
    "prev_delay_min", "weather_severity", "preceding_train_gap_min", "hour", "dow", "is_peak",
    "station_hour_hist_delay", "segment_hist_run_delta",
]


@pytest.fixture(scope="session")
def artifact_dir(tmp_path_factory) -> Path:
    d = tmp_path_factory.mktemp("artifacts")
    rng = np.random.default_rng(0)
    X = rng.uniform(0, 10, size=(600, len(FEATURES)))
    X[:, FEATURES.index("weather_severity")] = rng.integers(0, 4, 600)
    y = 0.8 * X[:, FEATURES.index("weather_severity")] - 0.1 * X[:, FEATURES.index("prev_delay_min")] - 0.5 + rng.normal(0, 0.3, 600)
    base = {"verbosity": -1, "num_leaves": 7, "min_data_in_leaf": 10, "seed": 1}
    for name, extra in {"p50": {"objective": "regression"}, "p10": {"objective": "quantile", "alpha": 0.1},
                        "p90": {"objective": "quantile", "alpha": 0.9}}.items():
        lgb.train({**base, **extra}, lgb.Dataset(X, y), num_boost_round=40).save_model(str(d / f"eta_model_{name}.txt"))
    (d / "feature_schema.json").write_text(json.dumps({
        "model_version": "test-1", "features": FEATURES, "peak_hours": [7, 8, 9, 17, 18, 19],
        "timezone": "Asia/Kolkata", "station_hour_hist_delay": {"BVI|8": 1.5}, "segment_hist_run_delta": {"BVI": 0.2},
        "metrics": {"mae_min": 1.0},
    }), encoding="utf-8")
    return d


@pytest.fixture()
def client(artifact_dir):
    with TestClient(create_app(artifact_dir)) as c:
        yield c


def make_payload(**over):
    p = {
        "train_id": "WR1001", "current_station_seq": 1, "current_delay_min": 4.0, "weather_severity": 2,
        "preceding_train_gap_min": 6.0, "current_station_scheduled_dwell_min": 2.0,
        "remaining_stops": [
            {"station_code": "BVI", "station_seq": 2, "scheduled_arrival_iso": "2026-12-20T08:00:00+05:30",
             "scheduled_segment_min": 18, "segment_km": 22, "scheduled_dwell_min": 1},
            {"station_code": "PLG", "station_seq": 3, "scheduled_arrival_iso": "2026-12-20T08:40:00Z",
             "scheduled_segment_min": 35, "segment_km": 42, "scheduled_dwell_min": 1},
            {"station_code": "DRD", "station_seq": 4, "scheduled_arrival_iso": "2026-12-20T09:20:00Z",
             "scheduled_segment_min": 33, "segment_km": 40, "scheduled_dwell_min": 0},
        ],
    }
    p.update(over)
    return p
