"""Train LightGBM point + quantile models predicting delta_delay_min = target_delay_min - prev_delay_min."""
from __future__ import annotations

import argparse
import json
import logging
from datetime import datetime, timezone
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
PEAK_HOURS = [7, 8, 9, 17, 18, 19]
TIMEZONE = "Asia/Kolkata"
FEATURES = [
    "station_seq", "segment_km", "scheduled_segment_min", "sched_speed_kmh",
    "prev_dwell_sched_min", "prev_delay_min", "weather_severity", "preceding_train_gap_min",
    "hour", "dow", "is_peak", "station_hour_hist_delay", "segment_hist_run_delta",
]
log = logging.getLogger("train")


def load_logs(path: Path) -> pd.DataFrame:
    return pd.read_csv(path, parse_dates=["scheduled_arrival", "actual_arrival"])


def build_features(raw: pd.DataFrame) -> pd.DataFrame:
    # Strict chronological order by the moment each observation became known.
    df = raw.sort_values(["actual_arrival", "run_id", "station_seq"], kind="mergesort").reset_index(drop=True)
    df = df[df["station_seq"] > 0].reset_index(drop=True)
    df["hour"] = df["scheduled_arrival"].dt.hour
    df["dow"] = df["scheduled_arrival"].dt.dayofweek
    df["is_peak"] = df["hour"].isin(PEAK_HOURS).astype(int)
    df["sched_speed_kmh"] = df["segment_km"] / df["scheduled_segment_min"] * 60.0
    df["delta_delay_min"] = df["target_delay_min"] - df["prev_delay_min"]
    # Lag/rolling history: shift(1) before expanding so a row never sees itself or the future.
    df["station_hour_hist_delay"] = (
        df.groupby(["station_code", "hour"])["target_delay_min"].transform(lambda s: s.shift(1).expanding().mean())
    )
    df["segment_hist_run_delta"] = (
        df.groupby("station_code")["delta_delay_min"].transform(lambda s: s.shift(1).expanding().mean())
    )
    return df


def history_tables(df: pd.DataFrame) -> tuple[dict, dict]:
    sh = df.groupby(["station_code", "hour"])["target_delay_min"].mean()
    sg = df.groupby("station_code")["delta_delay_min"].mean()
    return ({f"{c}|{h}": round(float(v), 4) for (c, h), v in sh.items()},
            {str(c): round(float(v), 4) for c, v in sg.items()})


def fit(params: dict, X: pd.DataFrame, y: pd.Series, seed: int) -> lgb.Booster:
    cut = int(len(X) * 0.9)  # chronological validation tail inside the training window
    dtr = lgb.Dataset(X.iloc[:cut], y.iloc[:cut])
    dva = lgb.Dataset(X.iloc[cut:], y.iloc[cut:], reference=dtr)
    p = {**params, "learning_rate": 0.05, "num_leaves": 31, "min_data_in_leaf": 40,
         "feature_fraction": 0.9, "bagging_fraction": 0.8, "bagging_freq": 1, "seed": seed, "verbosity": -1}
    return lgb.train(p, dtr, num_boost_round=1000, valid_sets=[dva],
                     callbacks=[lgb.early_stopping(50, verbose=False)])


def rmse(a: np.ndarray) -> float:
    return float(np.sqrt(np.mean(np.square(a))))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--data", type=Path, default=ROOT / "data" / "train_logs.csv")
    ap.add_argument("--artifacts", type=Path, default=ROOT / "artifacts")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    df = build_features(load_logs(args.data))
    split = int(len(df) * 0.8)
    train, test = df.iloc[:split], df.iloc[split:]
    assert train["actual_arrival"].max() <= test["actual_arrival"].min(), "time split violated"
    log.info("rows=%d train=%d test=%d (train ends %s, test starts %s)", len(df), len(train), len(test),
             train["actual_arrival"].max(), test["actual_arrival"].min())

    X_tr, y_tr, X_te = train[FEATURES], train["delta_delay_min"], test[FEATURES]
    specs = {"p50": {"objective": "regression"},
             "p10": {"objective": "quantile", "alpha": 0.1},
             "p90": {"objective": "quantile", "alpha": 0.9}}
    models = {name: fit(p, X_tr, y_tr, args.seed) for name, p in specs.items()}

    prev = test["prev_delay_min"].to_numpy()
    actual = test["target_delay_min"].to_numpy()
    pred_delta = models["p50"].predict(X_te, num_iteration=models["p50"].best_iteration)
    pred = np.maximum(0.0, prev + pred_delta)
    naive = prev
    mae_m, mae_n = float(np.mean(np.abs(actual - pred))), float(np.mean(np.abs(actual - naive)))
    rmse_m, rmse_n = rmse(actual - pred), rmse(actual - naive)
    lo = models["p10"].predict(X_te, num_iteration=models["p10"].best_iteration)
    hi = models["p90"].predict(X_te, num_iteration=models["p90"].best_iteration)
    d = test["delta_delay_min"].to_numpy()
    coverage = float(np.mean((d >= lo) & (d <= hi)))
    metrics = {
        "mae_min": round(mae_m, 4), "rmse_min": round(rmse_m, 4),
        "naive_mae_min": round(mae_n, 4), "naive_rmse_min": round(rmse_n, 4),
        "mae_improvement_pct": round((1 - mae_m / mae_n) * 100, 2),
        "rmse_improvement_pct": round((1 - rmse_m / rmse_n) * 100, 2),
        "p10_p90_coverage": round(coverage, 4),
    }
    log.info("LightGBM  MAE=%.3f min  RMSE=%.3f min", mae_m, rmse_m)
    log.info("Naive     MAE=%.3f min  RMSE=%.3f min  (predicted_delay = prev_delay_min)", mae_n, rmse_n)
    log.info("Improvement over naive: MAE %.1f%%  RMSE %.1f%%", metrics["mae_improvement_pct"], metrics["rmse_improvement_pct"])
    log.info("P10-P90 empirical coverage on delta: %.1f%% (nominal 80%%)", coverage * 100)

    args.artifacts.mkdir(parents=True, exist_ok=True)
    iters = {}
    for name, m in models.items():
        m.save_model(str(args.artifacts / f"eta_model_{name}.txt"), num_iteration=m.best_iteration)
        iters[name] = int(m.best_iteration)
    hour_tab, seg_tab = history_tables(df)
    schema = {
        "model_version": "eta-lgbm-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"),
        "target": "delta_delay_min", "features": FEATURES, "peak_hours": PEAK_HOURS, "timezone": TIMEZONE,
        "station_hour_hist_delay": hour_tab, "segment_hist_run_delta": seg_tab,
        "best_iterations": iters, "metrics": metrics,
        "trained_rows": int(len(train)), "test_rows": int(len(test)),
    }
    (args.artifacts / "feature_schema.json").write_text(json.dumps(schema, indent=2), encoding="utf-8")
    log.info("artifacts saved to %s", args.artifacts)


if __name__ == "__main__":
    main()
