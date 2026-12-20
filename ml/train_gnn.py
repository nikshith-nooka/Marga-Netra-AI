"""Train the Bay Area road-sensor forecaster: a small graph neural network on PEMS-BAY. CPU, a few minutes.

Data: PEMS-BAY (325 Caltrans PeMS sensors, Bay Area freeways, 5-minute speeds in mph, 1 Jan to 30 Jun 2017),
from Zenodo record 4264005 (DOI 10.5281/zenodo.4264005), licence CC BY 4.0. Download with:
  python3 ml/train_gnn.py --download
The files are checked against the MD5 sums Zenodo publishes before anything is fitted.

Split by time, never shuffled: first 70% train, next 10% validation (early stopping), last 20% test.
Input: the last 12 readings (1 hour) of every sensor, plus the time of day and a weekend flag.
Output: the speed 15, 30 and 60 minutes ahead at every sensor.

Model (about 19k weights): a per-sensor layer over the hour of readings, then two graph layers that mix each
sensor with its neighbours (8 nearest sensors by straight-line distance, Gaussian weights), then a linear output
that predicts the change from the last reading. The same model with the graph switched off ("no graph") is
trained too, so the page can say whether the graph helps.

Outputs:
  ml/reports/pems_bay_metrics.json   metrics of the model and the baselines on the test part (committed)
  public/models/pems-bay-gnn.json     weights, graph, scaling, and one test day of readings (served to the browser)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import time
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "pems-bay"
REPORT = ROOT / "reports" / "pems_bay_metrics.json"
OUT = ROOT.parent / "public" / "models" / "pems-bay-gnn.json"
FILES = {  # name: md5 published by Zenodo
    "PEMS-BAY.csv": "c8dea58987a5882e946217c22fdb8256",
    "PEMS-BAY-META.csv": "6427ca7d8b37140535886dd66d6f0211",
}
ZENODO = "https://zenodo.org/api/records/4264005/files/{}/content"
SEED = 0
WINDOW = 12            # 12 readings = 1 hour
HORIZONS = [3, 6, 12]  # steps ahead: 15, 30, 60 minutes
K_NEIGHBOURS = 8
HIDDEN = 64
EPOCHS = 8
BATCH = 32             # time steps per batch (each with all 325 sensors)
DEMO_DAY = "2017-06-14"  # a Wednesday in the test part, shipped for the page to replay


def download() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        dest = RAW / name
        if not dest.exists():
            print("downloading", name)
            urllib.request.urlretrieve(ZENODO.format(name), dest)


def check() -> None:
    for name, md5 in FILES.items():
        got = hashlib.md5((RAW / name).read_bytes()).hexdigest()
        if got != md5:
            raise SystemExit(f"{name}: md5 {got}, expected {md5}. Download again with --download.")
    print("checksums ok")


def haversine_km(lat1, lng1, lat2, lng2):
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dp, dl = p2 - p1, np.radians(lng2 - lng1)
    a = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * 6371 * np.arcsin(np.sqrt(a))


def build_graph(meta: pd.DataFrame):
    """k nearest sensors by straight-line distance, Gaussian kernel weights, self loop, rows sum to 1."""
    lat, lng = meta["Latitude"].to_numpy(), meta["Longitude"].to_numpy()
    d = haversine_km(lat[:, None], lng[:, None], lat[None, :], lng[None, :])
    n = len(meta)
    nearest = np.argsort(d, axis=1)[:, 1:K_NEIGHBOURS + 1]
    sigma = float(np.std(d[np.arange(n)[:, None], nearest]))
    edges = []  # (row, col, weight) of the normalised matrix
    for i in range(n):
        cols = [i, *nearest[i].tolist()]
        w = np.exp(-(d[i, cols] / sigma) ** 2)
        w = w / w.sum()
        edges += [(i, int(c), float(round(x, 6))) for c, x in zip(cols, w)]
    a = np.zeros((n, n), dtype=np.float32)
    for r, c, w in edges:
        a[r, c] = w
    return a, edges, sigma


class GraphForecaster(nn.Module):
    """x: (batch, sensors, features) -> change from the last reading, scaled, for each horizon."""

    def __init__(self, n_in: int, adj: torch.Tensor | None):
        super().__init__()
        self.register_buffer("adj", adj if adj is not None else torch.eye(1))
        self.use_graph = adj is not None
        self.inp = nn.Linear(n_in, HIDDEN)
        self.g1, self.s1 = nn.Linear(HIDDEN, HIDDEN), nn.Linear(HIDDEN, HIDDEN, bias=False)
        self.g2, self.s2 = nn.Linear(HIDDEN, HIDDEN), nn.Linear(HIDDEN, HIDDEN, bias=False)
        self.out = nn.Linear(HIDDEN, len(HORIZONS))

    def mix(self, h):
        return torch.einsum("ij,bjk->bik", self.adj, h) if self.use_graph else h

    def forward(self, x):
        h = torch.relu(self.inp(x))
        h = torch.relu(self.g1(self.mix(h)) + self.s1(h))
        h = torch.relu(self.g2(self.mix(h)) + self.s2(h))
        return self.out(h)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--download", action="store_true")
    args = ap.parse_args()
    if args.download:
        download()
    check()
    torch.manual_seed(SEED)
    np.random.seed(SEED)
    torch.set_num_threads(4)

    speeds = pd.read_csv(RAW / "PEMS-BAY.csv", index_col=0, parse_dates=True)
    meta = pd.read_csv(RAW / "PEMS-BAY-META.csv", dtype={"sensor_id": str}).set_index("sensor_id").loc[speeds.columns].rename_axis("sensor_id").reset_index()
    v = speeds.to_numpy(np.float32)  # (T, N) mph; 0 = no reading
    T, N = v.shape
    t_train, t_val = int(T * 0.7), int(T * 0.8)
    stamps = speeds.index
    print(f"{T} steps x {N} sensors; train to {stamps[t_train - 1]}, val to {stamps[t_val - 1]}, test to {stamps[-1]}")

    # Missing readings (0) are filled with the last reading for inputs, and never scored as targets.
    filled = pd.DataFrame(np.where(v > 0, v, np.nan)).ffill().bfill().to_numpy(np.float32)
    mean, std = float(filled[:t_train].mean()), float(filled[:t_train].std())
    z = (filled - mean) / std
    minute = np.asarray(stamps.hour * 60 + stamps.minute)
    weekend = np.asarray(stamps.dayofweek >= 5, dtype=np.float32)
    tod_sin, tod_cos = np.sin(2 * np.pi * minute / 1440), np.cos(2 * np.pi * minute / 1440)

    def features(t: np.ndarray) -> np.ndarray:
        """Inputs for windows ending at time steps t: (len(t), N, WINDOW + 3)."""
        hist = np.stack([z[t - WINDOW + 1 + k] for k in range(WINDOW)], axis=-1)  # (B, N, 12)
        extra = np.stack([tod_sin[t], tod_cos[t], weekend[t]], axis=-1)[:, None, :].repeat(N, axis=1)
        return np.concatenate([hist, extra], axis=-1).astype(np.float32)

    def targets(t: np.ndarray):
        y = np.stack([v[t + h] for h in HORIZONS], axis=-1)  # (B, N, 3) mph, 0 = missing
        return y, (y > 0)

    hmax = max(HORIZONS)
    idx_train = np.arange(WINDOW - 1, t_train - hmax)
    idx_val = np.arange(t_train + WINDOW - 1, t_val - hmax)
    idx_test = np.arange(t_val + WINDOW - 1, T - hmax)

    adj_np, edges, sigma = build_graph(meta)
    adj = torch.from_numpy(adj_np)

    def predict(model, t_idx):
        model.eval()
        out = []
        with torch.no_grad():
            for i in range(0, len(t_idx), 256):
                t = t_idx[i:i + 256]
                d = model(torch.from_numpy(features(t))).numpy() * std
                out.append(filled[t][:, :, None] + d)
        return np.concatenate(out)

    def mae_rmse(pred, t_idx):
        y, m = targets(t_idx)
        err = np.where(m, pred - y, 0.0)
        n = m.sum(axis=(0, 1))
        return (np.abs(err).sum(axis=(0, 1)) / n).tolist(), np.sqrt((err ** 2).sum(axis=(0, 1)) / n).tolist()

    def train(use_graph: bool):
        torch.manual_seed(SEED)
        model = GraphForecaster(WINDOW + 3, adj if use_graph else None)
        opt = torch.optim.Adam(model.parameters(), lr=1e-3)
        rng = np.random.default_rng(SEED)
        best, best_state, history = math.inf, None, []
        for epoch in range(EPOCHS):
            model.train()
            order = rng.permutation(idx_train)
            for i in range(0, len(order), BATCH):
                t = order[i:i + BATCH]
                y, m = targets(t)
                x = torch.from_numpy(features(t))
                d_true = torch.from_numpy(((y - filled[t][:, :, None]) / std).astype(np.float32))
                mask = torch.from_numpy(m)
                loss = (torch.abs(model(x) - d_true) * mask).sum() / mask.sum()  # MAE, the reported metric
                opt.zero_grad()
                loss.backward()
                opt.step()
            val_mae = float(np.mean(mae_rmse(predict(model, idx_val), idx_val)[0]))
            history.append(round(val_mae, 4))
            print(f"  {'graph' if use_graph else 'no graph'} epoch {epoch + 1}: val MAE {val_mae:.3f} mph")
            if val_mae < best:
                best, best_state = val_mae, {k: x.clone() for k, x in model.state_dict().items()}
        model.load_state_dict(best_state)
        return model, history

    started = time.time()
    gnn, gnn_hist = train(True)
    flat, flat_hist = train(False)
    train_seconds = round(time.time() - started)

    # Baselines.
    last = filled[idx_test][:, :, None].repeat(len(HORIZONS), axis=-1)
    slot = (minute // 5) + 288 * weekend.astype(int)  # 5-minute slot of the day, weekday / weekend
    ha_table = np.zeros((576, N), dtype=np.float32)
    for s in range(576):
        rows = (slot[:t_train] == s)
        vals = np.where(v[:t_train][rows] > 0, v[:t_train][rows], np.nan)
        ha_table[s] = np.nanmean(vals, axis=0)
    ha = np.stack([ha_table[slot[idx_test + h]] for h in HORIZONS], axis=-1)

    names = {15: 0, 30: 1, 60: 2}
    rows = {}
    for label, pred in (("graph_network", predict(gnn, idx_test)), ("no_graph", predict(flat, idx_test)),
                        ("last_value", last), ("historical_average", ha)):
        mae, rmse = mae_rmse(pred, idx_test)
        rows[label] = {f"{mins}min": {"mae_mph": round(mae[i], 3), "rmse_mph": round(rmse[i], 3)} for mins, i in names.items()}
    print(json.dumps(rows, indent=1))

    params = sum(p.numel() for p in gnn.parameters())
    metrics = {
        "dataset": {
            "name": "PEMS-BAY", "source": "https://doi.org/10.5281/zenodo.4264005",
            "licence": "CC BY 4.0 (as published on Zenodo record 4264005, uploaded by Semin Kwak, EPFL). Original readings: Caltrans PeMS, prepared by Li et al. (DCRNN, ICLR 2018).",
            "sensors": N, "steps": T, "step_minutes": 5, "from": str(stamps[0]), "to": str(stamps[-1]), "unit": "mph",
            "split": {"train": [str(stamps[0]), str(stamps[t_train - 1])], "val": [str(stamps[t_train]), str(stamps[t_val - 1])],
                      "test": [str(stamps[t_val]), str(stamps[-1])]},
            "test_windows": len(idx_test),
        },
        "model": {"type": "graph neural network (2 graph layers)", "weights": params, "hidden": HIDDEN, "window_steps": WINDOW,
                  "neighbours": K_NEIGHBOURS, "graph": f"{K_NEIGHBOURS} nearest sensors by straight-line distance, Gaussian kernel (sigma {sigma:.2f} km), rows normalised",
                  "loss": "mean absolute error", "epochs": EPOCHS, "seed": SEED, "train_seconds": train_seconds, "device": "CPU",
                  "val_mae_by_epoch": {"graph_network": gnn_hist, "no_graph": flat_hist}},
        "test": rows,
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(metrics, indent=1) + "\n")

    # Browser file: weights, graph, scaling, sensors, one test day, and a reference prediction for the parity test.
    day = np.where(stamps.normalize() == pd.Timestamp(DEMO_DAY))[0]
    first = int(day[0]) - WINDOW + 1  # include the hour before midnight so 00:00 has a full window
    last_t = int(day[-1])
    w = lambda p: np.round(p.detach().numpy().astype(np.float64), 6).tolist()
    sd = gnn.state_dict()
    t_ref = np.array([int(day[0]) + 8 * 12])  # 08:00
    ref = predict(gnn, t_ref)[0]
    browser = {
        "about": "Graph neural network trained on PEMS-BAY (CC BY 4.0). See MODEL_CARD_GNN.md.",
        "mean": round(mean, 6), "std": round(std, 6), "window": WINDOW, "horizons_min": [h * 5 for h in HORIZONS],
        "sensors": [{"id": str(r.sensor_id), "lat": round(float(r.Latitude), 5), "lng": round(float(r.Longitude), 5),
                     "fwy": f"{r.Fwy}{r.Dir}", "name": str(r.Name)} for r in meta.itertuples()],
        "edges": edges,
        "weights": {k: w(sd[k]) for k in ("inp.weight", "inp.bias", "g1.weight", "g1.bias", "s1.weight", "g2.weight", "g2.bias", "s2.weight", "out.weight", "out.bias")},
        "day": {"date": DEMO_DAY, "start": str(stamps[first]), "steps": last_t - first + 1 + hmax,
                # Tenths of mph; 0 = no reading. Rows are time steps, columns sensors.
                "speeds": np.round(v[first:last_t + 1 + hmax] * 10).astype(int).tolist(),
                "historical_average": np.round(ha_table[slot[first:last_t + 1 + hmax]] * 10).astype(int).tolist()},
        "reference": {"t": str(stamps[int(t_ref[0])]), "prediction_mph": np.round(ref, 3).tolist()},
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(browser, separators=(",", ":")))
    print(f"wrote {REPORT} and {OUT} ({OUT.stat().st_size // 1024} KB); {params} weights; {train_seconds}s")


if __name__ == "__main__":
    main()
