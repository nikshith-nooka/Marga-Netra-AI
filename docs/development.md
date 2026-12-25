# Development guide

Storage, testing, retraining, deployment, offline support and security. [Back to the README](../README.md)

## Database and API

- **Database:** only IndexedDB in the visitor's browser, with two stores, `reports` and `feedback`. They are created on first use; there are no migrations to run.
- **API:** none. The app has no back end. It calls the public services listed under [Privacy](data-and-privacy.md#privacy). The Worker answers `/api/*` with 404.
- **Accounts:** none. Everything is guest-only and stays in the browser, so there is nothing to sync and no server-side accounts.

## Testing

```bash
npm test                     # unit tests (Vitest); add --coverage for line coverage of src/services
npm run e2e                  # Playwright, no retries, every project in playwright.config.ts
npx playwright test --project=desktop
```

`npm test` checks the forecast, the New York feed, map styles, place search, place reports, saved alerts, the demo city,
that the browser's graph network matches PyTorch's prediction, that the routes table, the Worker list and the sitemap
agree, colour contrast, that the numbers on /about and in the README match the metrics file, and that "Ask about MargaNetra"
answers 20 real questions (19 right) and refuses off-topic ones. `npm run e2e` runs on nine device profiles (Chromium
phones and desktops, WebKit iPhones and iPads) and desktop Firefox: every screen by its address and after a reload,
/admin and /login are 404 screens, the forecast, Your data, the theme, axe on every screen in light and dark (0 serious
or critical), every screen under the live Content-Security-Policy, offline after one visit, and visual snapshots of five
screens (Linux). GitHub Actions (`.github/workflows/ci.yml`) runs all of it on every push to `main` and uploads JUnit XML.

## Retraining the models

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

## Deployment

The live site is a static site on Cloudflare Workers (`nikshith-marga-netra`). `npm run deploy` builds and publishes it with the commit in the deploy message; pushing to GitHub does not. Unknown addresses get the app's not-found page with status 404. Details: [cloudflare/README.md](../cloudflare/README.md).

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
- Dependabot and CodeQL are on. Report a vulnerability privately: [SECURITY.md](../SECURITY.md).
