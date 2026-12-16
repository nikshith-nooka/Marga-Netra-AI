"""Fit, choose and test the road-speed forecaster and the slowdown alert.

Data: ml/data/raw (see ml/download.py and ml/data_manifest.json).
Split by time, never shuffled:
  train  2026-01-01 .. 2026-07-31
  val    2026-08-01 .. 2026-09-30   (all choices are made here)
  test   2026-10-01 .. 2026-12-11   (never used to choose anything)

The forecast test was scored twice: the first run showed two dead sensors (0 km/h all year),
found by looking at train; after dropping bad sensors and adding the "drift" candidate the
final run was scored again. Both runs are in DATASET.md.

Output (small, committed): src/data/forecastModel.json
Full numbers (not committed): ml/reports/metrics.json

Usage: python3 ml/train.py
"""
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import average_precision_score, f1_score, precision_score, recall_score

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
OUT = ROOT.parent / "src" / "data" / "forecastModel.json"
REPORT = ROOT / "reports" / "metrics.json"

VAL_FROM, TEST_FROM = pd.Timestamp("2026-08-01"), pd.Timestamp("2026-10-01")
HORIZONS = [15, 30, 45, 60]
STEP = 5  # minutes
SEED = 7
MAX_ZERO_SHARE = 0.25


def check_manifest() -> None:
    m = json.loads((ROOT / "data_manifest.json").read_text())
    for f in m["files"]:
        p = ROOT.parent / f["path"]
        h = hashlib.sha256(p.read_bytes()).hexdigest()
        if h != f["sha256"]:
            raise SystemExit(f"checksum mismatch: {p}")
    print("manifest ok:", len(m["files"]), "files")


def load_speeds() -> pd.DataFrame:
    df = pd.read_csv(RAW / "speeds.csv", dtype={"link_id": str})
    df["t"] = pd.to_datetime(df["data_as_of"]).dt.floor(f"{STEP}min")
    df["kmh"] = df["speed"].astype(float) * 1.609344
    # The feed writes 0 when a sensor has no reading (two roads read 0 all year), so 0 = missing.
    zero_share = df[pd.to_datetime(df["data_as_of"]) < VAL_FROM].groupby("link_id")["speed"].apply(lambda s: float((s == 0).mean()))
    bad = sorted(zero_share[zero_share > MAX_ZERO_SHARE].index)
    print("dropped roads (more than 25% zero readings in train):", bad)
    df = df[~df["link_id"].isin(bad) & (df["kmh"] > 0) & (df["kmh"] <= 160)]
    df = df.groupby(["link_id", "t"], as_index=False)["kmh"].mean()
    df.attrs["dropped_links"] = bad
    return df


def add_weather(df: pd.DataFrame) -> pd.DataFrame:
    w = pd.read_csv(RAW / "weather.csv")
    w["hour"] = pd.to_datetime(w["time"])
    w = w.rename(columns={w.columns[1]: "rain_mm"})[["hour", "rain_mm"]]
    df["hour"] = df["t"].dt.floor("h")
    df = df.merge(w, on="hour", how="left")
    df["rain_mm"] = df["rain_mm"].fillna(0.0)
    return df


def bin_of(t: pd.Series) -> np.ndarray:
    return (t.dt.hour * 4 + t.dt.minute // 15).to_numpy()


def weekend_of(t: pd.Series) -> np.ndarray:
    return (t.dt.dayofweek >= 5).astype(int).to_numpy()


def main() -> None:
    check_manifest()
    df = load_speeds()
    dropped = df.attrs["dropped_links"]
    print("readings:", len(df), "links:", df["link_id"].nunique())

    train_mask = df["t"] < VAL_FROM
    # Free-flow speed per road = 85th percentile of its train-period speeds.
    ff = df[train_mask].groupby("link_id")["kmh"].quantile(0.85).rename("ff")
    df = df.merge(ff, on="link_id")
    df["ratio"] = (df["kmh"] / df["ff"]).clip(0, 1.5)
    df = add_weather(df)

    # Typical-day profile from train only: median speed ratio per (weekday/weekend, 15-min slot).
    tr = df[df["t"] < VAL_FROM]
    prof = tr.assign(wk=weekend_of(tr["t"]), b=bin_of(tr["t"])).groupby(["wk", "b"])["ratio"].median()
    profile = np.ones((2, 96))
    for (wk, b), v in prof.items():
        profile[wk, b] = v

    def prof_at(t: pd.Series) -> np.ndarray:
        return profile[weekend_of(t), bin_of(t)]

    df = df.sort_values(["link_id", "t"]).reset_index(drop=True)
    df["p_now"] = prof_at(df["t"])
    key = df.set_index(["link_id", "t"])["ratio"]

    def future(h: int) -> np.ndarray:
        idx = pd.MultiIndex.from_arrays([df["link_id"], df["t"] + pd.Timedelta(minutes=h)])
        return key.reindex(idx).to_numpy()

    past15 = future(-15)
    split = np.where(df["t"] < VAL_FROM, "train", np.where(df["t"] < TEST_FROM, "val", "test"))

    report = {"rows": int(len(df)), "links": int(df["link_id"].nunique()), "dropped_links": dropped,
              "split_rows": {s: int((split == s).sum()) for s in ["train", "val", "test"]},
              "horizons": {}}
    model = {"horizons": {}}
    FEATS = ["ratio", "p_now", "p_fut", "rain_mm"]

    for h in HORIZONS:
        y = future(h)
        p_fut = prof_at(df["t"] + pd.Timedelta(minutes=h))
        X = np.column_stack([df["ratio"], df["p_now"], p_fut, df["rain_mm"]])
        Xt = np.column_stack([X, df["ratio"] - past15])  # with 15-min trend (not available in the app)
        ok = ~np.isnan(y)
        okt = ok & ~np.isnan(past15)
        ffv = df["ff"].to_numpy()

        def mae_kmh(pred, s, m=ok):
            sel = m & (split == s)
            return float(np.mean(np.abs(pred[sel] - y[sel]) * ffv[sel]))

        def rmse_kmh(pred, s, m=ok):
            sel = m & (split == s)
            return float(np.sqrt(np.mean(((pred[sel] - y[sel]) * ffv[sel]) ** 2)))

        tr_, va_ = ok & (split == "train"), ok & (split == "val")
        cands = {"persistence": df["ratio"].to_numpy(), "typical_day": p_fut}
        fitted = {}
        # Drift: today's ratio, moved by k times how the typical day changes over the horizon.
        # k is fitted on train by absolute error (the error we report), not squared error.
        drift = (p_fut - df["p_now"]).to_numpy()
        ks = np.round(np.arange(0.0, 1.01, 0.05), 2)
        k_best = min(ks, key=lambda k: mae_kmh(df["ratio"].to_numpy() + k * drift, "train"))
        cands["drift"] = df["ratio"].to_numpy() + k_best * drift
        for a in [0.0, 1.0, 10.0]:
            r = Ridge(alpha=a).fit(X[tr_], y[tr_])
            cands[f"linear_a{a:g}"] = r.predict(np.nan_to_num(X))
            fitted[f"linear_a{a:g}"] = r
        rt = Ridge(alpha=1.0).fit(Xt[okt & (split == "train")], y[okt & (split == "train")])
        pred_trend = rt.predict(np.nan_to_num(Xt))
        # Bigger reference model (not shipped): gradient-boosted trees on the same 4 inputs.
        rng = np.random.default_rng(SEED)
        sub = np.flatnonzero(tr_)
        sub = rng.choice(sub, size=min(400_000, len(sub)), replace=False)
        gb = HistGradientBoostingRegressor(max_iter=200, random_state=SEED).fit(X[sub], y[sub])
        pred_gb = gb.predict(np.nan_to_num(X))

        val_scores = {k: mae_kmh(v, "val") for k, v in cands.items()}
        shippable = {k: v for k, v in val_scores.items() if k.startswith("linear") or k in ("persistence", "drift")}
        chosen = min(shippable, key=shippable.get)
        pred = cands[chosen]

        # Interval from val residuals (ratio units): 10th..90th percentile.
        res_val = (y[va_] - pred[va_])
        q10, q90 = float(np.quantile(res_val, 0.10)), float(np.quantile(res_val, 0.90))
        te = ok & (split == "test")
        inside = (y[te] >= pred[te] + q10) & (y[te] <= pred[te] + q90)

        hr = {
            "val_mae_kmh": val_scores,
            "val_mae_kmh_with_trend": mae_kmh(pred_trend, "val", okt),
            "val_rmse_kmh": rmse_kmh(pred, "val"),
            "val_mae_kmh_gbt_reference": mae_kmh(pred_gb, "val"),
            "chosen": chosen,
            "drift_k_fitted_on_train": float(k_best),
            "train_mae_kmh": mae_kmh(pred, "train"),
            "test_mae_kmh": mae_kmh(pred, "test"),
            "test_rmse_kmh": rmse_kmh(pred, "test"),
            "test_mae_kmh_persistence": mae_kmh(cands["persistence"], "test"),
            "test_mae_kmh_typical_day": mae_kmh(cands["typical_day"], "test"),
            "test_mae_ratio": float(np.mean(np.abs(pred[te] - y[te]))),
            "test_interval_coverage": float(inside.mean()),
            "test_rows": int(te.sum()),
        }
        report["horizons"][str(h)] = hr
        coef = ([0.0, 1.0, 0.0, 0.0, 0.0] if chosen == "persistence"
                else [0.0, 1.0, -float(k_best), float(k_best), 0.0] if chosen == "drift"
                else [float(fitted[chosen].intercept_)] + [float(c) for c in fitted[chosen].coef_])
        model["horizons"][str(h)] = {
            "chosen": chosen, "intercept": round(coef[0], 6), "weights": dict(zip(FEATS, [round(c, 6) for c in coef[1:]])),
            "q10": round(q10, 4), "q90": round(q90, 4),
            "val_mae_kmh": round(val_scores[chosen], 3), "val_rmse_kmh": round(hr["val_rmse_kmh"], 3), "test_mae_kmh": round(hr["test_mae_kmh"], 3),
            "test_rmse_kmh": round(hr["test_rmse_kmh"], 3), "train_mae_kmh": round(hr["train_mae_kmh"], 3),
            "test_mae_kmh_persistence": round(hr["test_mae_kmh_persistence"], 3),
            "test_interval_coverage": round(hr["test_interval_coverage"], 3),
            "test_mae_ratio": round(hr["test_mae_ratio"], 4),
        }
        print(h, json.dumps({k: (round(v, 3) if isinstance(v, float) else v) for k, v in hr.items() if k != "val_mae_kmh"}),
              {k: round(v, 3) for k, v in val_scores.items()})

    # ---------- Slowdown alert ----------
    # First try: will a police-reported crash happen near this road soon? Reported, not shipped.
    report["crash_study"] = alert_study(df, past15, split, crash_label(df), np.ones(len(df), bool))["report"]
    # Shipped: will the road be below half its usual free-flow speed 30 minutes from now?
    y30 = future(30)
    alert = alert_study(df, past15, split, np.nan_to_num(y30, nan=9.0) < 0.5, ~np.isnan(y30))
    report["alert"] = alert["report"]
    alert["model"]["crash_study"] = {
        "label": "a police-reported crash within 150 m of the road in the next 30 minutes",
        "test": {k: round(v, 4) for k, v in report["crash_study"]["logistic"]["test"].items()},
        "original_rule_test": {k: round(v, 4) for k, v in report["crash_study"]["original_rule"]["test_at_app_threshold_0.48"].items()},
    }

    # How much slower are roads in the rain? Median of (speed ratio / typical ratio), train only, wet vs dry.
    trn = (df["t"] < VAL_FROM).to_numpy()
    rel = (df["ratio"] / df["p_now"]).to_numpy()
    rain = df["rain_mm"].to_numpy()
    dry = float(np.median(rel[trn & (rain == 0)]))
    rain_effect = {}
    for name, m in [("light", (rain >= 0.5) & (rain < 4)), ("heavy", rain >= 4)]:
        rain_effect[name] = {"factor": round(float(np.median(rel[trn & m])) / dry, 3), "readings": int((trn & m).sum())}
    print("rain effect", rain_effect)
    report["rain_effect"] = rain_effect
    model["rain_effect"] = rain_effect

    model.update({
        "about": "Road speed forecaster fitted on NYC DOT 5-minute speeds (25 roads, 2026). Ratios are speed / usual free-flow speed.",
        "features": FEATS,
        "profile": {"weekday": [round(v, 4) for v in profile[0]], "weekend": [round(v, 4) for v in profile[1]]},
        "data": {"rows": report["rows"], "links": report["links"], "dropped_links": report["dropped_links"], "split_rows": report["split_rows"],
                 "train": "2026-01-01..2026-07-31", "val": "2026-08-01..2026-09-30", "test": "2026-10-01..2026-12-11",
                 "step_min": STEP},
        "alert": alert["model"],
    })
    model["checks"] = parity_checks(model)
    OUT.write_text(json.dumps(model, indent=1) + "\n")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, indent=2) + "\n")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


def parity_checks(model):
    """A few inputs with the answers Python gives, so the browser code can be tested against them."""
    prof = model["profile"]
    out = []
    for ratio, dow, minute, rain in [(0.9, 1, 8 * 60, 0.0), (0.4, 1, 17 * 60 + 30, 2.0), (1.0, 6, 3 * 60, 0.0), (0.6, 3, 23 * 60 + 50, 0.5)]:
        def p(d, m):
            return (prof["weekend"] if d in (0, 6) else prof["weekday"])[(m % 1440) // 15]
        row = {"ratio": ratio, "dayOfWeek": dow, "minuteOfDay": minute, "rainMm": rain, "expected": {}}
        for h in HORIZONS:
            hm = model["horizons"][str(h)]
            fm = minute + h
            fd = (dow + 1) % 7 if fm >= 1440 else dow
            w = hm["weights"]
            v = hm["intercept"] + w["ratio"] * ratio + w["p_now"] * p(dow, minute) + w["p_fut"] * p(fd, fm) + w["rain_mm"] * rain
            row["expected"][str(h)] = round(min(1.5, max(0.03, v)), 6)
        out.append(row)
    return out


def crash_label(df):
    """True when a crash is reported within 150 m of the road in the next 30 minutes."""
    pts = pd.read_csv(RAW / "link_points.csv", dtype={"link_id": str}).drop_duplicates("link_id")
    cr = pd.read_csv(RAW / "crashes.csv")
    cr["t"] = pd.to_datetime(cr["crash_date"].str[:10] + " " + cr["crash_time"])
    cr = cr.dropna(subset=["latitude", "longitude"])
    cr = cr[(cr["latitude"] > 40) & (cr["longitude"] < -73)]
    lab = np.zeros(len(df), dtype=bool)
    link_crashes = {}
    for _, row in pts.iterrows():
        xy = []
        for pair in str(row["link_points"]).split():
            try:
                la, lo = map(float, pair.split(","))
                xy.append((la, lo))
            except ValueError:
                continue
        if not xy:
            continue
        P = np.array(xy)
        # metres, local equirectangular
        dy = (cr["latitude"].to_numpy()[:, None] - P[None, :, 0]) * 111320
        dx = (cr["longitude"].to_numpy()[:, None] - P[None, :, 1]) * 111320 * np.cos(np.radians(40.7))
        near = (np.sqrt(dx ** 2 + dy ** 2).min(axis=1) < 150)
        link_crashes[row["link_id"]] = np.sort(cr["t"].to_numpy()[near])
    lid = df["link_id"].to_numpy()
    tt = df["t"].to_numpy()
    for link, times in link_crashes.items():
        sel = np.flatnonzero(lid == link)
        if len(times) == 0 or len(sel) == 0:
            continue
        t0 = tt[sel]
        i = np.searchsorted(times, t0, side="left")
        j = np.searchsorted(times, t0 + np.timedelta64(30, "m"), side="right")
        lab[sel] = j > i
    return lab


def alert_study(df, past15, split, lab, ok):
    """Fit a logistic model for `lab` on rows where `ok`; compare with the original hand-set rule
    and with simply saying "slow now, slow later". Thresholds are chosen on val by best F1."""
    ratio = df["ratio"].to_numpy()
    p_now = df["p_now"].to_numpy()
    hour = df["t"].dt.hour.to_numpy()
    drop_typ = p_now - ratio
    trend = np.nan_to_num(ratio - past15)
    X = np.column_stack([ratio, drop_typ, trend, np.sin(2 * np.pi * hour / 24), np.cos(2 * np.pi * hour / 24)])

    # Original app rule (hand-set weights), using what a reading provides.
    ci = np.clip(1 - ratio, 0, 1)
    delay_est = np.maximum(0, (1 / np.maximum(ratio, 0.1) - 1) * 1.8)
    rule = ci * 0.3755 + (1 - np.minimum(ratio, 1)) * 0.2993 + np.minimum(delay_est / 5, 1) * 0.2229

    out = {}
    tr, va, te = ok & (split == "train"), ok & (split == "val"), ok & (split == "test")
    out["positives"] = {s: int(lab[ok & (split == s)].sum()) for s in ["train", "val", "test"]}
    out["rows"] = {s: int((ok & (split == s)).sum()) for s in ["train", "val", "test"]}
    lr = LogisticRegression(max_iter=500).fit(X[tr], lab[tr])
    p = lr.predict_proba(X)[:, 1]

    def best_thr(score):
        qs = np.quantile(score[va], np.linspace(0.02, 0.999, 200))
        f = [f1_score(lab[va], score[va] >= q) for q in qs]
        return float(qs[int(np.argmax(f))])

    onset = te & (ratio >= 0.5)  # harder: roads that are still fine now

    def scores(score, thr, te=te):
        yhat = score[te] >= thr
        return {"precision": float(precision_score(lab[te], yhat, zero_division=0)),
                "recall": float(recall_score(lab[te], yhat, zero_division=0)),
                "f1": float(f1_score(lab[te], yhat, zero_division=0)),
                "pr_auc": float(average_precision_score(lab[te], score[te])),
                "base_rate": float(lab[te].mean()),
                "accuracy": float((yhat == lab[te]).mean())}

    thr_lr, thr_rule = best_thr(p), best_thr(rule)
    out["logistic"] = {"threshold": thr_lr, "val_f1": float(f1_score(lab[va], p[va] >= thr_lr)), "test": scores(p, thr_lr),
                       "test_onset": scores(p, thr_lr, onset),
                       # Is the shown chance honest? Mean predicted vs actual share, in five bands.
                       "test_calibration": [
                           {"band": f"{lo:.1f}-{lo + 0.2:.1f}", "predicted": round(float(p[b].mean()), 3),
                            "actual": round(float(lab[b].mean()), 3), "rows": int(b.sum())}
                           for lo in (0.0, 0.2, 0.4, 0.6, 0.8)
                           for b in [te & (p >= lo) & (p < lo + 0.2 + (lo == 0.8))] if b.any()]}
    # The app has no reading from 15 minutes ago, so it passes 0 for that input. Score it that way too.
    X0 = X.copy()
    X0[:, 2] = 0.0
    out["logistic"]["test_as_used_in_app"] = scores(lr.predict_proba(X0)[:, 1], thr_lr)
    out["logistic"]["test_onset_as_used_in_app"] = scores(lr.predict_proba(X0)[:, 1], thr_lr, onset)
    out["slow_now_rule"] = {"test": scores((ratio < 0.5).astype(float), 0.5)}
    out["original_rule"] = {"threshold_chosen_on_val": thr_rule, "test": scores(rule, thr_rule),
                            "test_at_app_threshold_0.48": scores(rule, 0.48),
                            "test_onset_at_val_threshold": scores(rule, thr_rule, onset)}
    # Share of the fitted model's weight per input (absolute standardised coefficient).
    std = X[tr].std(axis=0)
    w = np.abs(lr.coef_[0] * std)
    names = ["Speed vs usual (ratio)", "Drop below typical for this time", "Change in last 15 min", "Hour of day (sin)", "Hour of day (cos)"]
    imp = [{"feature": n, "importance_pct": round(float(x / w.sum() * 100), 2)} for n, x in zip(names, w)]
    imp.sort(key=lambda d: -d["importance_pct"])
    out["importance"] = imp
    print("alert", json.dumps(out, indent=1))
    model = {"intercept": float(lr.intercept_[0]), "weights": [float(c) for c in lr.coef_[0]],
             "inputs": ["ratio", "drop_vs_typical", "change_15min", "hour_sin", "hour_cos"],
             "threshold": round(thr_lr, 4), "test": {k: round(v, 4) for k, v in out["logistic"]["test"].items()},
             "val_f1": round(out["logistic"]["val_f1"], 4), "importance": imp,
             "original_rule_test": {k: round(v, 4) for k, v in out["original_rule"]["test_at_app_threshold_0.48"].items()},
             "original_rule_best_test": {k: round(v, 4) for k, v in out["original_rule"]["test"].items()},
             "slow_now_rule_test": {k: round(v, 4) for k, v in out["slow_now_rule"]["test"].items()},
             "onset_test": {k: round(v, 4) for k, v in out["logistic"]["test_onset"].items()},
             "positives": out["positives"], "rows": out["rows"],
             "app_test": {k: round(v, 4) for k, v in out["logistic"]["test_as_used_in_app"].items()},
             "app_onset_test": {k: round(v, 4) for k, v in out["logistic"]["test_onset_as_used_in_app"].items()},
             "calibration": out["logistic"]["test_calibration"],
             "label": "the road is below half its usual free-flow speed 30 minutes from now"}
    return {"model": model, "report": out}


if __name__ == "__main__":
    main()
