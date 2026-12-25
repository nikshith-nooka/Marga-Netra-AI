# Features, screens and models

Every screen, what runs behind each feature, and more screenshots. [Back to the README](../README.md)

<p align="center"><img src="banner.svg" alt="MargaNetra: traffic maps, a graph neural network forecast and a planning demo" width="100%"></p>

## Features

| Screen | Address | What you can do |
|---|---|---|
| Bay Area sensor forecast | `/bay-area-forecast` | Pick a sensor and a time; see the forecast next to what really happened |
| Live Radar | `/radar` | Report an alert, filter alerts, New York speeds, three map styles, export |
| 3D Globe | `/globe` | Click or search a place for typical traffic, weather and nearby roads |
| Demo city | `/dashboard` and 10 tabs | Predictor, queue spread, detours, green wave, upgrades, closure test, weekly view |
| About | `/about` | Where each result comes from, the measured results, and "Ask about MargaNetra" |
| Your data | `/your-data` | Count, download or delete everything this browser holds |

- **Bay Area sensor forecast** (`/bay-area-forecast`): speed 15, 30 and 60 minutes ahead at 325 freeway sensors from a graph neural network, on a map, with the last reading, the usual speed and what really happened next to each forecast.
- **Live Radar**: night, road and satellite maps, alerts by type and severity, New York road speeds, and a form to add your own alert. Export your alerts and feedback as a file.
- **3D Globe**: click a city or any point, or search, to get typical speed, congestion, delay on a 5 km drive, weather, nearby main roads and tips.
- **Traffic Predictor**: speed 15 to 60 minutes ahead with a likely range, and buttons to say whether it looks right.
- **How Forecasts Work**: test results next to the simplest possible guess, and sliders to try the forecast.
- **Planning tools on the demo city**: how a queue spreads, detours, ambulance green wave, road upgrades, road closure tests and a weekly view. Queue spread and detours use simple formulas with assumed values (for example, a queue grows at 12 km/h). The rest are rules of thumb and example figures.
- **Spoken briefings** in English, Hindi and Telugu, using your browser's own voices.

| | |
|---|---|
| ![A place report for Manhattan](screenshots/globe-place-report.jpg) Place report | ![Traffic Predictor](screenshots/traffic-predictor.jpg) Traffic Predictor |
| ![How Forecasts Work](screenshots/how-forecasts-work.jpg) How Forecasts Work | <img src="screenshots/phone-live-radar.jpg" width="240" alt="Live Radar on a phone"> Phone |

## More screenshots

| Desktop, light | Desktop, dark |
|---|---|
| ![Bay Area forecast on a desktop, light theme](screenshots/desktop-light.png) | ![Bay Area forecast on a desktop, dark theme](screenshots/desktop-dark.png) |

| Phone, light | Phone, dark |
|---|---|
| <img src="screenshots/mobile-light.png" width="260" alt="About page on a phone, light theme"> | <img src="screenshots/mobile-dark.png" width="260" alt="About page on a phone, dark theme"> |

## AI map

| Feature | Kind | What runs | Where |
|---|---|---|---|
| Bay Area sensor forecast | Ours, trained | Graph neural network, 17,731 weights, PyTorch training, plain TypeScript forward pass | Browser, offline once loaded |
| Traffic Predictor (New York) | Ours, fitted | Current speed moved along the usual daily pattern, fitted on NYC DOT speeds | Browser |
| Slowdown alert | Ours, trained | Logistic regression on NYC DOT speeds | Browser |
| Typical traffic in globe place reports | Ours, fitted | Usual congestion for the local hour, learned from New York roads | Browser (weather and roads need the internet) |
| Queue spread, detours, green wave, upgrades, closure test, spoken briefings | Rules | Formulas and templates with assumed values; briefings read aloud with the browser's own voices | Browser |
| Ask about MargaNetra (About page) | Rules | Keyword retrieval (BM25) over written answers from this README; no answer below a threshold | Browser, offline |
| Pretrained models | None | No pretrained encoder or language model is used | - |
| Gemini | None | Not used | - |

## Model card summary

Graph neural network on PEMS-BAY, test part (25 May to 30 June 2017), average error in mph, lower is better.
Every number is from [ml/reports/pems_bay_metrics.json](../ml/reports/pems_bay_metrics.json); re-run on 21 December 2026
with `python3 ml/train_gnn.py`, all twelve numbers came out the same.

| Minutes ahead | [Graph network](../ml/reports/pems_bay_metrics.json) | [No graph](../ml/reports/pems_bay_metrics.json) | [Last reading stays](../ml/reports/pems_bay_metrics.json) |
|---|---|---|---|
| 15 | [1.40](../ml/reports/pems_bay_metrics.json) | [1.41](../ml/reports/pems_bay_metrics.json) | [1.59](../ml/reports/pems_bay_metrics.json) |
| 30 | [1.84](../ml/reports/pems_bay_metrics.json) | [1.86](../ml/reports/pems_bay_metrics.json) | [2.17](../ml/reports/pems_bay_metrics.json) |
| 60 | [2.36](../ml/reports/pems_bay_metrics.json) | [2.38](../ml/reports/pems_bay_metrics.json) | [3.03](../ml/reports/pems_bay_metrics.json) |

The graph itself adds little: the same model without it is within 0.02 mph. Full cards: [MODEL_CARD_GNN.md](../MODEL_CARD_GNN.md),
[MODEL_CARD_FORECAST.md](../MODEL_CARD_FORECAST.md) (New York forecast, numbers in [src/data/forecastModel.json](../src/data/forecastModel.json)),
[MODEL_CARD_ALERT.md](../MODEL_CARD_ALERT.md).

## Diagrams

![Architecture of MargaNetra: Cloudflare serves the files, the app runs in the visitor's browser and asks public services for maps, New York speeds, place names, roads and weather](architecture.svg)

What happens when you click a point on the globe:

![Sequence of a place report: the browser asks for the place name, weather, nearby roads and your own alerts at the same time, then estimates the usual speed for the local hour](place-report.svg)
