# Slowdown alert

**What it does.** Gives the chance that a road will be below half its free-flow speed 30 minutes from now, and raises an alert at 40.8% or more.

**How.** Logistic regression on five inputs: speed ratio, how far that is below usual, the change over the last 15 minutes, and the hour (two inputs). The app has no reading from 15 minutes ago, so it uses 0 for the change. The threshold gave the best F1 on the validation months.

## Test results

435,076 readings, 1 October to 11 December 2026. The road was slow 33.3% of the time.

| | Precision | Recall | F1 | PR-AUC |
|---|---|---|---|---|
| **As the app uses it** | 0.724 | 0.798 | 0.759 | 0.799 |
| With the 15-minute change | 0.741 | 0.789 | 0.764 | 0.822 |
| "Slow now, so slow later" | 0.760 | 0.755 | 0.758 | 0.656 |
| First version's rule, at its 0.48 threshold | 0.796 | 0.685 | 0.736 | 0.791 |

On roads that were **not yet slow** (12.2% became slow):

| | Precision | Recall | F1 | PR-AUC |
|---|---|---|---|---|
| **As the app uses it** | 0.392 | 0.174 | 0.241 | 0.285 |
| With the 15-minute change | 0.436 | 0.245 | 0.314 | 0.335 |

## Is the percentage honest?

With all five inputs, on the test months:

| Shown | Average shown | Actually slow |
|---|---|---|
| 0 to 20% | 7.3% | 6.5% |
| 20 to 40% | 29.3% | 24.3% |
| 40 to 60% | 49.9% | 51.5% |
| 60 to 80% | 70.4% | 75.9% |
| 80 to 100% | 87.0% | 91.9% |

This was not measured separately for the app's version with the change set to 0.

## What did not work: crashes

The first version claimed to detect incidents. We tested that against police reports of a crash within 150 m in the next 30 minutes (0.68% of readings):

| | Precision | Recall | PR-AUC |
|---|---|---|---|
| Fitted model | 0.011 | 0.010 | 0.009 |
| First version's rule | 0.008 | 0.318 | 0.008 |

Both are close to guessing, so the app makes no crash predictions. Some road shapes in the feed are cut short, so a few crashes may have been missed.

## Limits

- Most of its score comes from roads that are already slow. It misses about 5 in 6 new slowdowns.
- Fitted on 25 New York roads; not tested elsewhere.
- Do not use it to send crews or close roads.
