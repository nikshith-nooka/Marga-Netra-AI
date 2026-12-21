<p align="center"><img src="docs/banner.svg" alt="MargaNetra: traffic maps, a graph neural network forecast and a planning demo" width="100%"></p>

<p align="center">
  <a href="https://github.com/nikshith-nooka/Marga-Netra-AI/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/nikshith-nooka/Marga-Netra-AI/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-blue"></a>
  <a href="https://marganetra.nikshith.cv"><img alt="Live: marganetra.nikshith.cv" src="https://img.shields.io/badge/live-marganetra.nikshith.cv-9A5B00"></a>
</p>

# MargaNetra (Neura-X)

**A traffic demo in the browser: a street map with alerts, a graph neural network that forecasts Bay Area freeway speeds, and a planning dashboard on a made-up city.**

It needs no account, no API key and no server of its own. Built for Neurax Hackathon 3.0, AI in Smart Cities. Live at https://marganetra.nikshith.cv.

| Desktop, light | Desktop, dark |
|---|---|
| ![Bay Area forecast on a desktop, light theme](docs/screenshots/desktop-light.png) | ![Bay Area forecast on a desktop, dark theme](docs/screenshots/desktop-dark.png) |

| Phone, light | Phone, dark |
|---|---|
| <img src="docs/screenshots/mobile-light.png" width="260" alt="About page on a phone, light theme"> | <img src="docs/screenshots/mobile-dark.png" width="260" alt="About page on a phone, dark theme"> |

## What it does

- **Forecasts** the speed at 325 Bay Area freeway sensors 15, 30 and 60 minutes ahead with a small graph neural network that runs in your browser, on a recorded test day.
- **Maps traffic**: your own alerts on a street, road or satellite map, live New York road speeds, and a 3D globe that estimates how busy any place usually is at this hour.
- **Lets you practise planning** on a made-up city: queues, detours, an ambulance green wave, road upgrades and closures. Nothing is sent anywhere.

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
Every number is from [ml/reports/pems_bay_metrics.json](ml/reports/pems_bay_metrics.json); re-run on 21 December 2026
with `python3 ml/train_gnn.py`, all twelve numbers came out the same.

| Minutes ahead | [Graph network](ml/reports/pems_bay_metrics.json) | [No graph](ml/reports/pems_bay_metrics.json) | [Last reading stays](ml/reports/pems_bay_metrics.json) |
|---|---|---|---|
| 15 | [1.40](ml/reports/pems_bay_metrics.json) | [1.41](ml/reports/pems_bay_metrics.json) | [1.59](ml/reports/pems_bay_metrics.json) |
| 30 | [1.84](ml/reports/pems_bay_metrics.json) | [1.86](ml/reports/pems_bay_metrics.json) | [2.17](ml/reports/pems_bay_metrics.json) |
| 60 | [2.36](ml/reports/pems_bay_metrics.json) | [2.38](ml/reports/pems_bay_metrics.json) | [3.03](ml/reports/pems_bay_metrics.json) |

The graph itself adds little: the same model without it is within 0.02 mph. Full cards: [MODEL_CARD_GNN.md](MODEL_CARD_GNN.md),
[MODEL_CARD_FORECAST.md](MODEL_CARD_FORECAST.md) (New York forecast, numbers in [src/data/forecastModel.json](src/data/forecastModel.json)),
[MODEL_CARD_ALERT.md](MODEL_CARD_ALERT.md).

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
| ![A place report for Manhattan](docs/screenshots/globe-place-report.jpg) Place report | ![Traffic Predictor](docs/screenshots/traffic-predictor.jpg) Traffic Predictor |
| ![How Forecasts Work](docs/screenshots/how-forecasts-work.jpg) How Forecasts Work | <img src="docs/screenshots/phone-live-radar.jpg" width="240" alt="Live Radar on a phone"> Phone |

## Measured results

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

## Tech stack

React 19, TypeScript, Vite 8 and Tailwind CSS 4 with the Ledger theme (IBM Plex Sans, Plex Mono for numbers, light, dark or automatic). MapLibre GL JS draws the map, react-globe.gl and three.js the globe, Recharts the charts. Vitest and Playwright run the tests. The New York forecast was fitted in Python with numpy, pandas and scikit-learn; the graph network was trained with PyTorch and runs in the browser from a JSON file of weights (no runtime library).

## Architecture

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

![Architecture of MargaNetra: Cloudflare serves the files, the app runs in the visitor's browser and asks public services for maps, New York speeds, place names, roads and weather](docs/architecture.svg)

Everything runs in the browser. `src/services` holds the logic:

| File | Job |
|---|---|
| `mapStyle.ts`, `liveSpeeds.ts` | Map styles and New York road speeds |
| `placeData.ts`, `trafficService.ts` | Weather and roads for a place, and the place and city reports |
| `forecastModel.ts` | The forecast and slowdown alert, from `src/data/forecastModel.json` (8 KB) |
| `graphModel.ts` | The graph neural network, from `public/models/pems-bay-gnn.json` (1 MB, 350 KB compressed) |
| `neuraxService.ts` | The demo city and its planning formulas |
| `localStore.ts` | Your alerts and feedback, in the browser's IndexedDB |

What happens when you click a point on the globe:

![Sequence of a place report: the browser asks for the place name, weather, nearby roads and your own alerts at the same time, then estimates the usual speed for the local hour](docs/place-report.svg)

### Repository structure

```text
src/            React app: components/, services/ (the logic), data/ (fitted forecast, demo city)
tests/          Vitest tests for the services
ml/             Python scripts that download the data and fit the forecast; not needed to run the app
public/         Videos, posters and globe pictures
cloudflare/     Prepares and serves the site on Cloudflare
docs/           Diagrams and screenshots
```

### Database and API

- **Database:** only IndexedDB in the visitor's browser, with two stores, `reports` and `feedback`. They are created on first use; there are no migrations to run.
- **API:** none. The app has no back end. It calls the public services listed under [Privacy](#privacy). The Worker answers `/api/*` with 404.
- **Accounts:** none. Everything is guest-only and stays in the browser, so there is nothing to sync and no server-side accounts.

## Quick start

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

To retrain the graph network (85 MB download from Zenodo; Python with numpy, pandas and PyTorch, CPU only, about 4 minutes):

```bash
python3 ml/train_gnn.py --download
```

It checks the files against Zenodo's MD5 sums and writes `public/models/pems-bay-gnn.json` and `ml/reports/pems_bay_metrics.json`. Two runs on 20 December 2026 gave the same numbers.

To refit the New York forecast (about 150 MB of downloads; Python with numpy, pandas and scikit-learn):

```bash
python3 ml/download.py
python3 ml/train.py
```

`train.py` checks the downloads against `ml/data_manifest.json` first. Run again on 17 December 2026 with the saved downloads, it wrote exactly the same `forecastModel.json`. `download.py` was not run again then; a fresh download may differ, because the city can correct old readings.

### Testing

```bash
npm test                     # unit tests (Vitest); add --coverage for line coverage of src/services
npm run e2e                  # Playwright, no retries, every project in playwright.config.ts
npx playwright test --project=desktop
```

`npm test` checks the forecast, the New York feed, map styles, place search, place reports, saved alerts, the demo city,
that the browser's graph network matches PyTorch's prediction, that the routes table, the Worker list and the sitemap
agree, colour contrast, that the numbers on /about and here match the metrics file, and that "Ask about MargaNetra"
answers 20 real questions (19 right) and refuses off-topic ones. `npm run e2e` runs on nine device profiles (Chromium
phones and desktops, WebKit iPhones and iPads) and desktop Firefox: every screen by its address and after a reload,
/admin and /login are 404 screens, the forecast, Your data, the theme, axe on every screen in light and dark (0 serious
or critical), every screen under the live Content-Security-Policy, offline after one visit, and visual snapshots of five
screens (Linux). GitHub Actions (`.github/workflows/ci.yml`) runs all of it on every push to `main` and uploads JUnit XML.

### Deployment

The live site is a static site on Cloudflare Workers (`nikshith-marga-netra`). `npm run deploy` builds and publishes it with the commit in the deploy message; pushing to GitHub does not. Unknown addresses get the app's not-found page with status 404. Details: [cloudflare/README.md](cloudflare/README.md).

## Offline support

After the first visit a service worker (`public/sw.js`) keeps the app shell, every screen's code, the Bay Area model
and the globe pictures (about 9 MB), so the app opens with no connection. A banner says when you are offline and what
still works; About has the same list. The background videos are not cached; offline their poster shows.

| Feature | Offline |
|---|---|
| Bay Area forecast (its model and recorded day) | Yes |
| Neura-X demo city, Traffic Predictor, saved alerts and feedback, About, Your data, "Ask about MargaNetra" | Yes |
| Typical traffic for a listed city on the globe | Yes, without weather |
| Street and satellite maps, New York speeds | No. The map says so; the alert list still works |
| Searching for a place, weather, nearby roads | No |

The site can be installed as an app (it has a web manifest).

## Security

- Headers on every response: Content-Security-Policy without `unsafe-inline` (the globe's three injected styles are allowed by hash), HSTS, `nosniff`, Referrer-Policy, Permissions-Policy and `frame-ancestors 'self'` (`cloudflare/prepare.mjs`). `e2e/csp.spec.ts` loads every screen under that policy.
- No back end, no accounts, no secrets in the code; CI scans the built files for keys and runs `npm audit --omit=dev`.
- Dependabot and CodeQL are on. Report a vulnerability privately: [SECURITY.md](SECURITY.md).

## Privacy

Alerts, feedback and your theme choice stay in your browser; `/your-data` shows, downloads or deletes them. There is no tracking and no account. These public services receive only what they need to answer:

| Service | Receives |
|---|---|
| OpenFreeMap, EOX | The map area on screen |
| NYC Open Data | A request for the latest speeds |
| Open-Meteo | The coordinates of the place you open |
| Nominatim | Your search text, or the coordinates you click |
| Overpass | An area around the place you open |

## Sources and licences

| Source | Used for | Terms |
|---|---|---|
| [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org) | Map styles and tiles | Free, no key; attribution shown on the map |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Map data, roads, place names | ODbL |
| [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX | Satellite map | CC BY 4.0, contains modified Copernicus Sentinel data 2016 |
| [NYC DOT Traffic Speeds](https://data.cityofnewyork.us/Transportation/DOT-Traffic-Speeds-NBE/i4gi-tjb9), [NYPD crashes](https://data.cityofnewyork.us/Public-Safety/Motor-Vehicle-Collisions-Crashes/h9gi-nx95) | Live speeds, fitting and testing | NYC Open Data terms |
| [PEMS-BAY](https://doi.org/10.5281/zenodo.4264005) (Caltrans PeMS, prepared by Li et al., DCRNN, ICLR 2018) | Training and replaying the graph network | CC BY 4.0, as stated on Zenodo record 4264005 |
| [Open-Meteo](https://open-meteo.com) | Weather | CC BY 4.0; the free API is for non-commercial use |
| Nominatim, Overpass | Place search, nearby roads | ODbL data from public servers with fair-use limits ([Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/): at most one request a second, no heavy use) |
| NASA Blue Marble and topography, from the [three-globe](https://github.com/vasturiano/three-globe) examples (MIT) | Globe textures | Public domain images |
| Pexels videos 3078522 and 2103099 | Highway and intro video | Pexels License. The creators' names could not be looked up |
| Night sky | Globe background | Generated for this project |

[MapLibre GL JS](https://maplibre.org) (BSD-3-Clause) draws the map.

**Before commercial use**, get a paid Open-Meteo plan and your own Nominatim and Overpass service, or agree terms with a provider.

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

MargaNetra is for learning and planning. Do not use it for emergencies or to direct real traffic.

## Licence and citation

MIT, see [LICENSE](LICENSE). To cite MargaNetra, use [CITATION.cff](CITATION.cff) (GitHub shows "Cite this repository").
Data and map licences are listed under Sources and licences.

## Author

Nikshith Nooka, Malla Reddy University. Built for Neurax Hackathon 3.0, AI in Smart Cities.
