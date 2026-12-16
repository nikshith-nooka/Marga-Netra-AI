# MargaNetra (Neura-X)

A city traffic dashboard that runs in your browser. It shows a street map with traffic alerts you can add to, a 3D globe that tells you how busy a place usually is at this hour, and a control-room dashboard for practising on a demo city.

It is for learning and for trying out traffic planning ideas. It needs no account with any company, no API key and no server of its own. Built for Neurax Hackathon 3.0, AI in Smart Cities. The live site is https://marganetra.nikshith.cv.

![Live Radar over New York with the satellite map](docs/screenshots/live-radar-satellite.jpg)

## What is real and what is a demo

| Part | What you see |
|---|---|
| Street map, satellite map, place names | Real, from OpenStreetMap and Sentinel-2 |
| Road speed colours on the map | Real sensor readings, **New York City only**, with the time of the last reading, marked as old after an hour. The city's feed can stop: on 16 December 2026 its newest reading was from 11 December |
| Weather in a place report | Real, from Open-Meteo |
| Speed, congestion and delay in a place or city report | **An estimate**: how busy roads usually are at that local hour, learned from New York roads. Every report says it is not a live reading |
| Your alerts | Real, yours, saved on your device only |
| The six San Francisco alerts on first open | Samples, each labelled "Sample alert (not live)" |
| The Neura-X dashboard (436 roads, incidents, savings, weekly figures) | A **demo city**. The header says so on every tab. Its roads, junctions, weekly figures and trips are made up, and so are the savings in time, fuel, carbon and money. Deploy, broadcast and green wave buttons are practice runs; nothing is sent. Police, city and hospital names appear only as examples: none of them is involved |
| The highway video and the sign-in | Stock footage and a demo. Any sign-in details work, so do not use a real password |

## Features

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

Details: [MODEL_CARD_FORECAST.md](MODEL_CARD_FORECAST.md), [MODEL_CARD_ALERT.md](MODEL_CARD_ALERT.md), [DATASET.md](DATASET.md).

## Technology

React 19, TypeScript, Vite 8 and Tailwind CSS 4. MapLibre GL JS draws the map, react-globe.gl and three.js the globe, Recharts the charts. Vitest runs the tests. The forecast was fitted in Python with numpy, pandas and scikit-learn.

## Architecture

![Architecture of MargaNetra: Cloudflare serves the files, the app runs in the visitor's browser and asks public services for maps, New York speeds, place names, roads and weather](docs/architecture.svg)

Everything runs in the browser. `src/services` holds the logic:

| File | Job |
|---|---|
| `mapStyle.ts`, `liveSpeeds.ts` | Map styles and New York road speeds |
| `placeData.ts`, `trafficService.ts` | Weather and roads for a place, and the place and city reports |
| `forecastModel.ts` | The forecast and slowdown alert, from `src/data/forecastModel.json` (8 KB) |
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
- **API:** none. The app has no back end. It calls the public services listed under [Privacy](#privacy).

## Setup

You need Node.js 22.12 or newer.

```bash
npm ci
npm run dev       # http://127.0.0.1:5400
npm test          # 45 tests
npm run lint      # type check
npm run build     # static site in dist/
npm run preview
```

The project uses npm with a committed `package-lock.json`. The older bun lockfile was removed so there is one source of truth. `dist/` can be hosted on any static host.

**Environment variables:** none. **Docker:** none; there is nothing to run but static files.

To refit the forecast (about 150 MB of downloads; Python with numpy, pandas and scikit-learn):

```bash
python3 ml/download.py
python3 ml/train.py
```

`train.py` checks the downloads against `ml/data_manifest.json` first. Run again on 17 December 2026 with the saved downloads, it wrote exactly the same `forecastModel.json`. `download.py` was not run again then; a fresh download may differ, because the city can correct old readings.

### Testing

`npm test` checks the forecast, the New York feed, map styles, place search, place reports, saved alerts and the demo city. It uses no network. GitHub Actions (`.github/workflows/ci.yml`) runs the install, type check, tests and build on every push to `main` and `dev`. There are no automatic browser tests.

### Deployment

The live site is a static site on Cloudflare Workers. `npm run deploy` builds and publishes it; pushing to GitHub does not. Details: [cloudflare/README.md](cloudflare/README.md).

## What needs the internet

| Feature | Offline |
|---|---|
| Street and satellite maps, New York speeds | No. The map says so; the alert list still works |
| Searching for a place, weather, nearby roads | No |
| Typical traffic for a listed city on the globe | Yes, without weather |
| Neura-X dashboard, forecasts, saved alerts and feedback | Yes, once the page is open |

There is no offline install: opening the page for the first time needs a connection to wherever it is hosted.

## Privacy

Alerts and feedback stay in your browser. There is no tracking. These public services receive only what they need to answer:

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
- Some small grey labels have less contrast than WCAG AA asks for.
- The sign-in is a demo and protects nothing.
- Your alerts are tied to one browser. Clearing its data deletes them; export them first.

## Future work

- Road speeds for more cities, where a free and open feed exists.
- Daily patterns learned from each region instead of New York only.
- A hosted place search, if the site gets more visitors than the public servers allow.

MargaNetra is for learning and planning. Do not use it for emergencies or to direct real traffic.

## Author

Nikki Nooka. Built for Neurax Hackathon 3.0, AI in Smart Cities.
