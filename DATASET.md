# Data

The forecast and the slowdown alert are fitted on public New York City data. Raw files go to `ml/data/raw` and are not committed. `ml/data_manifest.json` records the query, row count, size and SHA-256 of every file, and `ml/train.py` stops if a file does not match.

| File | Rows | Source | Terms |
|---|---|---|---|
| `speeds.csv` | 2,795,810 | NYC DOT Traffic Speeds NBE (`i4gi-tjb9`), 30 roads, 1 Jan to 11 Dec 2026, one reading every 5 minutes | NYC Open Data terms |
| `links.csv`, `link_points.csv` | 30 and 5,000 | Same source: road names and shapes | NYC Open Data terms |
| `crashes.csv` | 79,280 | NYPD Motor Vehicle Collisions (`h9gi-nx95`), same dates | NYC Open Data terms |
| `weather.csv` | hourly | Open-Meteo historical weather for New York | CC BY 4.0 |

The 30 roads are the ones with the most readings since 1 October 2026. That choice uses how many readings a road has, not their values.

## Cleaning

- Speeds are converted from mph to km/h. Values above 160 km/h are dropped.
- **0 means "no reading".** 17.7% of readings are 0, and two roads read 0 all year. Zeros are dropped.
- Five roads with more than 25% zeros in the training months are left out: 4456452, 4616193, 4616194, 4616255, 4616346.

That leaves 2,117,553 readings on 25 roads. A road's free-flow speed is the 85th percentile of its training readings. Models work with the ratio of speed to free-flow speed.

## Splits

Split by date, never shuffled:

| Part | Dates | Readings | Use |
|---|---|---|---|
| Train | 1 Jan to 31 Jul | 1,292,995 | Fit |
| Validation | 1 Aug to 30 Sep | 380,481 | Every choice |
| Test | 1 Oct to 11 Dec | 444,077 | Report |

## How often the test part was scored

More than once, and this is the full story:

1. **First run, 30 roads, zeros kept.** "No change" won on validation at every horizon, with test errors of 6.96, 8.35, 9.43 and 10.32 km/h. The run then stopped on missing values, which led to the dead sensors.
2. **After cleaning**, with one new candidate ("drift"). It won on validation at every horizon and is what ships. Later runs repeated the same forecast with the same results. The errors are not comparable with the first run, because the roads and readings differ.
3. **Alert.** The first target was crashes. It failed, so the target became slow traffic. The alert was then refitted once without class weights, so that the percentage shown is honest.

No setting was picked by its test score, but the test part was not completely unseen when the cleaning and the alert target changed.

## Rain

On the training months, light rain (0.5 to 4 mm in the hour) came with speeds 5.1% lower than usual (86,611 readings), and heavy rain (4 mm or more) 6.8% lower (4,997 readings). Place reports use these two numbers.

## Your data

Alerts and feedback stay in the browser's IndexedDB. "Export my reports" on the Live Radar saves them as a JSON file. Nothing is uploaded, and the forecast does not learn from them by itself.

## Demo city

`src/data/neuraxData.json` and `pretrainedModelArtifacts.json` describe a made-up network of 120 junctions and 436 roads that came with the project. They are not measurements and were not used for fitting or testing.
