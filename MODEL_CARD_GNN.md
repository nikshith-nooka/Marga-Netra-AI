# Bay Area sensor forecast (graph neural network)

**What it does.** Forecasts the speed at each of 325 freeway sensors in the San Francisco Bay Area (around San Jose)
15, 30 and 60 minutes ahead. Shown on `/bay-area-forecast`, labelled "Trained model".

**Where it runs.** In the browser. `src/services/graphModel.ts` runs the forward pass from the weights in
`public/models/pems-bay-gnn.json` (about 1 MB, 350 KB compressed). A unit test checks that it matches the PyTorch
prediction written into that file (largest difference under 0.01 mph).

## Data

PEMS-BAY: 325 Caltrans PeMS loop-detector sensors, a speed in mph every 5 minutes, 1 January to 30 June 2017
(52,116 time steps). Prepared by Li et al. for DCRNN (ICLR 2018). Downloaded from Zenodo record 4264005
(DOI 10.5281/zenodo.4264005, uploaded by Semin Kwak, EPFL), licence **CC BY 4.0** as stated on the record.
`ml/train_gnn.py --download` fetches the two CSV files and checks their MD5 sums against Zenodo's before fitting.
The pickled adjacency file on the same record is not used (a pickle can run code); the graph is built from the
sensor coordinates instead.

Missing readings (0, 0.003% of values) are filled with the last reading for inputs and never scored.

## Split

By time, never shuffled: first 70% train (to 7 May 2017 17:00), next 10% validation (to 25 May 19:15, used only to
keep the best epoch), last 20% test (25 May 19:20 to 30 June, 10,401 forecast moments × 325 sensors). Seed 0.

## Model

- Input per sensor: the last 12 readings (1 hour), scaled; time of day (sine, cosine); weekend flag.
- A per-sensor layer (64 units), then two graph layers: each sensor adds a weighted mix of itself and its
  8 nearest sensors by straight-line distance (Gaussian kernel, sigma 0.62 km, rows sum to 1).
- Output: the change from the last reading at 15, 30 and 60 minutes.
- 17,731 weights. Loss: mean absolute error. Adam, learning rate 0.001, 8 epochs, batches of 32 moments.
- Trained on a laptop CPU in 245 seconds (both the model and the no-graph version).

## Test results

Average error (MAE) in mph on the test part, lower is better. RMSE in brackets.

| Method | 15 min | 30 min | 60 min |
|---|---|---|---|
| **Graph neural network** | **1.40** (3.00) | **1.84** (4.18) | **2.36** (5.37) |
| Same model, no graph | 1.41 (3.04) | 1.86 (4.23) | 2.38 (5.41) |
| Last reading stays the same | 1.59 (3.37) | 2.17 (4.93) | 3.03 (6.96) |
| Usual speed for that time (historical average) | 2.69 (5.39) | 2.69 (5.39) | 2.69 (5.39) |

Exact values: `ml/reports/pems_bay_metrics.json` (1.398, 1.839, 2.360 for the model; 1.405, 1.857, 2.382 without
the graph; 1.588, 2.167, 3.031 for the last reading; 2.692 for the historical average).

- It beats "last reading stays" by 12% at 15 minutes and 22% at 60 minutes, and the historical average at every horizon.
- **The graph adds little**: the same network without neighbours is only 0.01 to 0.02 mph worse. Most of the gain
  comes from learning each sensor's recent trend and the time of day.
- Published models are better: DCRNN reports 1.38 / 1.74 / 2.07 mph at 15 / 30 / 60 minutes on its own split of
  PEMS-BAY (their windows and missing-value handling differ from these, so only a rough guide).

## Limits

- The graph links sensors by straight-line distance, not by road, so sensors on opposite carriageways are neighbours.
- One region, January to June 2017. Not tested anywhere else or on later years.
- It cannot see crashes, closures or events coming.
- The page replays one recorded test day (Wednesday 14 June 2017). It is not live and must not be used to direct traffic.
