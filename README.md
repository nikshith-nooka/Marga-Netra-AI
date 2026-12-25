# MargaNetra (Neura-X)

A traffic demo in the browser: a street map with alerts, a graph neural network that forecasts Bay Area freeway speeds, and a planning dashboard on a made-up city.

[Live site](https://marganetra.nikshith.cv) · [![CI](https://github.com/nikshith-nooka/Marga-Netra-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/Marga-Netra-AI/actions/workflows/ci.yml) · [MIT licence](LICENSE)

It needs no account, no API key and no server of its own. Built for Neurax Hackathon 3.0, AI in Smart Cities. MargaNetra is for learning and planning. Do not use it for emergencies or to direct real traffic.

![Bay Area forecast on a desktop, light theme](docs/screenshots/desktop-light.png)

More screenshots are in [docs/features.md](docs/features.md#more-screenshots).

## What it does

- **Forecasts** the speed at 325 Bay Area freeway sensors 15, 30 and 60 minutes ahead with a small graph neural network that runs in your browser, on a recorded test day.
- **Maps traffic**: your own alerts on a street, road or satellite map, live New York road speeds, and a 3D globe that estimates how busy any place usually is at this hour.
- **Lets you practise planning** on a made-up city: queues, detours, an ambulance green wave, road upgrades and closures. Nothing is sent anywhere.

Every screen and its address are listed in [docs/features.md](docs/features.md).

## What is real and what is a demo

| Part | What you see |
|---|---|
| Street map, satellite map, place names | Real, from OpenStreetMap and Sentinel-2 |
| Road speed colours on the map | Real sensor readings, **New York City only**, with the time of the last reading, marked as old after an hour. The city's feed can stop: on 16 December 2026 its newest reading was from 11 December |
| Weather in a place report | Real, from Open-Meteo |
| Speed, congestion and delay in a place or city report | **An estimate**: how busy roads usually are at that local hour, learned from New York roads. Every report says it is not a live reading |
| Bay Area sensor forecast | A **trained graph neural network** (PEMS-BAY, CC BY 4.0) running in your browser, replaying a **recorded** test day (14 June 2017). Not live |
| Your alerts | Real, yours, saved on your device only. "Your data" (`/your-data`) counts, downloads and deletes them |
| The six San Francisco alerts on first open | Samples, each labelled "Sample alert (not live)" |
| The Neura-X dashboard (436 roads, incidents, savings, weekly figures) | A **demo city**. The header says so on every tab. Its roads, junctions, weekly figures and trips are made up, and so are the savings in time, fuel, carbon and money. Deploy, broadcast and green wave buttons are practice runs; nothing is sent. Police, city and hospital names appear only as examples: none of them is involved |
| The highway video | Stock footage |

Every result carries a "Source:" label: **Trained model**, **Fitted formula**, **Rules**, **Demo data (made up)**, **Live data** or **Recorded data (not live)**. No language model and no pretrained encoder are used anywhere. There are no accounts: everything you add stays in your browser.

## How it works

Everything runs in the browser. Cloudflare serves static files, and the app asks public, keyless services for maps, New York speeds, place names, roads and weather.

```mermaid
flowchart LR
  V[Visitor's browser] -->|HTML, JS, model JSON| W[Cloudflare Worker<br/>nikshith-marga-netra<br/>static files, 404s, 301 from marga-netra]
  V --> SW[Service worker<br/>app shell + model cached]
  V --> IDB[(IndexedDB<br/>your alerts, feedback)]
  V -->|map tiles| OFM[OpenFreeMap / EOX]
  V -->|latest speeds| NYC[NYC Open Data]
  V -->|place search| NOM[Nominatim]
  V -->|nearby roads| OVP[Overpass]
  V -->|weather| OM[Open-Meteo]
  subgraph Browser
    GNN[graphModel.ts<br/>graph neural network]
    FC[forecastModel.ts<br/>NY forecast + alert]
    HELP[helpSearch.ts<br/>BM25 help]
  end
```

React 19, TypeScript, Vite 8 and Tailwind CSS 4 with the Ledger theme (IBM Plex Sans, Plex Mono for numbers, light, dark or automatic). MapLibre GL JS draws the map, react-globe.gl and three.js the globe, Recharts the charts. Vitest and Playwright run the tests. The New York forecast was fitted in Python with numpy, pandas and scikit-learn; the graph network was trained with PyTorch and runs in the browser from a JSON file of weights (no runtime library).

`src/services` holds the logic:

| File | Job |
|---|---|
| `mapStyle.ts`, `liveSpeeds.ts` | Map styles and New York road speeds |
| `placeData.ts`, `trafficService.ts` | Weather and roads for a place, and the place and city reports |
| `forecastModel.ts` | The forecast and slowdown alert, from `src/data/forecastModel.json` (8 KB) |
| `graphModel.ts` | The graph neural network, from `public/models/pems-bay-gnn.json` (1 MB, 350 KB compressed) |
| `neuraxService.ts` | The demo city and its planning formulas |
| `localStore.ts` | Your alerts and feedback, in the browser's IndexedDB |

There is no database or API beyond IndexedDB in the visitor's browser. What runs behind each feature is in the [AI map](docs/features.md#ai-map), and what each public service receives is in [docs/data-and-privacy.md](docs/data-and-privacy.md#privacy).

## Results

### Graph neural network (PEMS-BAY)

17,731 weights, trained on a laptop CPU in about 4 minutes (`ml/train_gnn.py`, seed 0). Data: 325 Caltrans PeMS sensors, January to June 2017, split by time 70 / 10 / 20. Average error on the test part (25 May to 30 June 2017) in mph, lower is better ([ml/reports/pems_bay_metrics.json](ml/reports/pems_bay_metrics.json)):

| Minutes ahead | Graph network | Same model, no graph | Last reading stays | Usual speed for the time |
|---|---|---|---|---|
| 15 | **1.40** | 1.41 | 1.59 | 2.69 |
| 30 | **1.84** | 1.86 | 2.17 | 2.69 |
| 60 | **2.36** | 2.38 | 3.03 | 2.69 |

It beats "last reading stays" by 12% to 22%, but **the graph itself adds little** (0.01 to 0.02 mph): most of the gain is each sensor's own trend and the time of day. Published models such as DCRNN do better. Details: [MODEL_CARD_GNN.md](MODEL_CARD_GNN.md).

### New York forecast

Tested on 444,077 readings from 25 New York roads, 1 October to 11 December 2026. None of them were used to fit or choose anything. Average error in km/h, lower is better:

| Minutes ahead | Forecast | "Speed stays the same" | "Usual speed for this hour" |
|---|---|---|---|
| 15 | **7.49** | 7.53 | 16.33 |
| 30 | **8.81** | 8.93 | 16.35 |
| 45 | **9.78** | 10.00 | 16.36 |
| 60 | **10.61** | 10.93 | 16.37 |

The forecast is only 0.5% to 3% better than assuming nothing changes. Larger models did worse on this measure, so the small one ships. The "likely" range, built to hold 80% of the time, held 77.5% to 77.8%.

The **slowdown alert** says whether a road will be below half its free-flow speed in 30 minutes. As the app uses it, it scores F1 0.759. Saying "slow now, so slow later" scores 0.758, and the rule in the first version of the app scored 0.736. On roads that are still clear it is weak: F1 0.24.

We also tried to predict **crashes** from speed. It does not work (precision 1.1%, against 0.7% by chance), so the app does not offer it.

Details: [MODEL_CARD_FORECAST.md](MODEL_CARD_FORECAST.md), [MODEL_CARD_ALERT.md](MODEL_CARD_ALERT.md), [DATASET.md](DATASET.md), [MODEL_CARD_GNN.md](MODEL_CARD_GNN.md).

## Run it locally

You need Node.js 22.12 or newer.

```bash
npm ci
npm run dev       # http://127.0.0.1:5400
npm test          # unit tests (Vitest)
npm run e2e       # browser tests (Playwright, desktop and phone, no retries)
npm run contrast  # colour contrast table (python3 scripts/ledger_contrast.py)
npm run lint      # type check
npm run build     # static site in dist/
npm run preview
```

The project uses npm with a committed `package-lock.json`. The older bun lockfile was removed so there is one source of truth. `dist/` can be hosted on any static host.

**Environment variables:** none. **Secrets:** none; the maps are keyless (OpenFreeMap, EOX). If a feature ever needs a key, set it with `npx wrangler@4 secret put NAME`, never in the code. **Docker:** none; there is nothing to run but static files.

Testing in detail, retraining the models, deployment, offline support and security are in the [development guide](docs/development.md).

## Project layout

```text
src/            React app: components/, services/ (the logic), data/ (fitted forecast, demo city)
tests/          Vitest tests for the services
ml/             Python scripts that download the data and fit the forecast; not needed to run the app
public/         Videos, posters and globe pictures
cloudflare/     Prepares and serves the site on Cloudflare
docs/           Diagrams and screenshots
```

## Data and licences

- **Code:** [MIT](LICENSE).
- **Bay Area forecast:** trained on PEMS-BAY (Caltrans PeMS, prepared by Li et al., DCRNN, ICLR 2018), CC BY 4.0.
- **New York forecast and live speeds:** NYC DOT Traffic Speeds, under the NYC Open Data terms.
- **Maps, place names and roads:** OpenFreeMap, OpenStreetMap (ODbL), Sentinel-2 cloudless by EOX (CC BY 4.0), Nominatim and Overpass.
- **Weather:** Open-Meteo (CC BY 4.0; the free API is for non-commercial use).
- **Your data:** alerts, feedback and your theme choice stay in your browser. There is no tracking and no account.

The full table of sources and terms, the note on commercial use and the privacy details are in [docs/data-and-privacy.md](docs/data-and-privacy.md). The datasets are described in [DATASET.md](DATASET.md).

## Limitations

- No free, keyless source of live traffic covers the whole world. Outside New York there are no live speeds.
- The typical daily pattern comes from 25 New York roads, mostly highways. Applied to London or Hyderabad it is a rough guide; local rush hours differ.
- Public Overpass servers are often full. The report then leaves out nearby roads and shows mapped cameras as "unknown".
- The satellite map is a 2016 mosaic at about 10 m per pixel, so it blurs when you zoom in.
- No camera footage is analysed anywhere in the app.
- On narrow phones, the 436-road table scrolls sideways.
- The Live Radar, the globe and a few dark panels stay dark in light mode (they sit on a night map or in space).
- Your alerts are tied to one browser. Clearing its data deletes them; export them first.

## Roadmap

- Road speeds for more cities, where a free and open feed exists.
- Daily patterns learned from each region instead of New York only.
- A hosted place search, if the site gets more visitors than the public servers allow.

## Licence and citation

MIT, see [LICENSE](LICENSE). To cite MargaNetra, use [CITATION.cff](CITATION.cff) (GitHub shows "Cite this repository").

## Author

Nikshith Nooka, Malla Reddy University. Built for Neurax Hackathon 3.0, AI in Smart Cities.
