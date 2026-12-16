# Speed forecast

**What it does.** Estimates a road's speed 15, 30, 45 and 60 minutes ahead.

**How.** It takes the current speed and moves it part of the way along the usual daily pattern:

`later = now + k × (usual later − usual now)`

Speeds are ratios to free-flow speed. The usual pattern is the median for each 15 minutes of the day, for weekdays and weekends. `k` is 0.5 at 15 minutes and 0.55 after that, fitted on the training months.

**Data.** See [DATASET.md](DATASET.md).

## Choosing it

Average error on the validation months, km/h:

| Candidate | 15 | 30 | 45 | 60 |
|---|---|---|---|---|
| **Drift (ships)** | **7.17** | **8.48** | **9.39** | **10.13** |
| No change | 7.18 | 8.51 | 9.49 | 10.28 |
| Gradient-boosted trees | 8.14 | 9.32 | 10.11 | 10.68 |
| Linear, with rain | 8.81 | 9.99 | 10.81 | 11.44 |
| Usual pattern only | 16.42 | 16.44 | 16.45 | 16.46 |

The trees and the linear model minimise squared error, which puts them at a disadvantage on average error. A tree model fitted for average error was not tried and might do better.

## Test results

| | 15 | 30 | 45 | 60 |
|---|---|---|---|---|
| Average error, km/h | 7.49 | 8.81 | 9.78 | 10.61 |
| No change, km/h | 7.53 | 8.93 | 10.00 | 10.93 |
| RMSE, km/h | 12.98 | 14.73 | 16.01 | 17.05 |
| 80% range held | 77.8% | 77.7% | 77.5% | 77.5% |

## Limits

- It is barely better than "no change", above all at 15 minutes.
- It cannot see a crash or closure coming.
- Rain is not an input. It showed no benefit beyond the current speed.
- It learned from 25 New York roads. Accuracy elsewhere has not been measured. In the demo city it is an illustration.
- Place reports on the globe use only the usual pattern, because there is no current speed there. On the New York test that alone had an error of about 16 km/h.
