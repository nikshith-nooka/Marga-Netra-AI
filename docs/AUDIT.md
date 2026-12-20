# Audit, December 2026

State audited: `ed07569` (main, 20 December 2026). This file records what the repo claimed, what the evidence
showed, and the plan. The fixes follow in later commits.

## Claims vs evidence

| Claim | Where | Evidence | Verdict |
|---|---|---|---|
| "Traffic decision-support system using graph neural networks" | GitHub description | No graph neural network anywhere: `grep -ri "gnn\|graph neural"` finds nothing in `src/` or `ml/`. The shipped forecast is a fitted "drift" formula and a logistic regression (`ml/train.py`, NYC DOT speeds) | **False** until a GNN is trained |
| Forecast beats simple guesses | README, MODEL_CARD_FORECAST.md | `src/data/forecastModel.json` holds the test numbers; 0.5% to 3% better than "no change" | True, honestly stated |
| Live New York road speeds | README | `src/services/liveSpeeds.ts` calls NYC Open Data, shows the reading time and marks old data | True |
| Neura-X city (436 roads, savings, incidents) | Dashboard | `src/data/neuraxData.json`, `pretrainedModelArtifacts.json`: made-up network; header says "sample data, not live" | Demo, labelled; header badge "v2.4 Active" implied a running system |
| Sign-in | Home, dashboard | `src/App.tsx`: any e-mail and password "work", nothing is checked or stored; a password field with no account behind it | **Fake feature**: remove |
| Each screen has an address | – | One address for everything: screens are React state, so reload or a shared link always lands on the video | **Missing** |
| 404 for unknown paths | `cloudflare/worker.js` | Every path without a dot answers 200 with the app | **Missing** |
| sitemap.xml, robots.txt, title per page | – | None; one title for all screens | **Missing** |
| Ledger theme, light/dark | – | Tailwind default slate/blue/indigo, dark screens only, rounded-3xl pills, no theme switch, system font | **Missing** |
| Live site | README | https://marganetra.nikshith.cv, Worker `nikshith-marganetra`; deploy message does not carry the commit | Rename to `marga-netra`, stamp commit |
| No browser tests | README | True: no Playwright | Add e2e |

## AI path (UI → code → output)

| Screen | Code | Output | Source label |
|---|---|---|---|
| Traffic Predictor, How forecasts work | `services/forecastModel.ts` ← `data/forecastModel.json` ← `ml/train.py` | speed in 15–60 min (fitted drift formula), slowdown chance (logistic regression) | Fitted formula; Trained model (logistic regression) |
| Globe place report | `services/trafficService.ts` | usual speed for the local hour (NYC daily pattern), weather | Fitted formula; Live data |
| Queue spread, detours, green wave, upgrades, closure test, briefings | `services/neuraxService.ts` | formulas with assumed values, templates | Rules; Demo data |
| (new) Bay Area sensor forecast | `services/graphModel.ts` ← `public/models/pems-bay-gnn.json` ← `ml/train_gnn.py` | speed in 15/30/60 min at 325 sensors | Trained model (graph neural network); Recorded data |

No language model and no pretrained encoder are used anywhere.

## Routes (planned)

`/`, `/radar`, `/globe`, `/bay-area-forecast`, `/dashboard` and one address per dashboard tab
(`/dashboard/how-forecasts-work`, `/roads`, `/topology`, `/predictor`, `/spillback`, `/diversion`, `/green-wave`,
`/infrastructure`, `/resilience`, `/weekly`), `/about`, `/privacy`, `/your-data`. Anything else, including `/admin` and
`/login`, gets the app's not-found page with status 404; `/api/*` and missing files get a plain 404.
`src/pages.ts`, `cloudflare/routes.js` and `public/sitemap.xml` are kept equal by `tests/routes.test.ts`.

## Accounts

Guest-only. Alerts and feedback already live in IndexedDB in the browser; there is nothing to sync, so no D1
accounts: one person's alerts on one device do not need a server. Remove the demo sign-in and add a "Your data"
page that counts, downloads and deletes everything.

## Security

- No secrets in the repo or the build: the app uses only keyless services (OpenFreeMap, EOX, NYC Open Data,
  Open-Meteo, Nominatim, Overpass). No old keys are referenced. CI greps `dist/` for key patterns.
- No API of its own, so no input to validate server-side and no CORS to set; the Worker answers `/api/*` with 404.
  If an API is ever added, CORS must be limited to `*.nikshith.cv`.
- Add a Content-Security-Policy listing exactly those services.
- `npm audit --omit=dev`: 0 vulnerabilities. No Python is shipped (the ML scripts run offline only).

## Plan

1. Train a small graph neural network on PEMS-BAY (CC BY 4.0) on CPU, with a seeded time split, baselines
   (last value, historical average, the same model without the graph) and a model card; serve weights as JSON and
   run it in the browser on a recorded test day, labelled as such.
2. Real routes, Worker 404s, sitemap, robots, titles and descriptions; remove the sign-in; add About, Privacy,
   Your data and Not found pages.
3. Ledger theme with the Marga-Netra accent, warn shifted toward yellow, Plex fonts, light/dark/auto, square-ish
   shapes, source labels on every result, errors with icon and words.
4. Unit tests (routes, contrast, model parity, about numbers) and Playwright e2e with retries 0, in CI on main.
5. Deploy as `nikshith-marga-netra` on `marga-netra.nikshith.cv` (Workers custom domain), verify live.

## 2026-12-20: one address

marganetra.nikshith.cv is the address (owner decision, matching the other apps). This Worker now serves it, and answers marga-netra.nikshith.cv with a 301 to the same path there. The old Worker `nikshith-marganetra` is retired once this is verified live.
