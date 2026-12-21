# Security Policy

## Supported versions

MargaNetra is a static web app with no release tags. Fixes go straight to `main` and are deployed from there.

| Version | Supported |
|---|---|
| The latest commit on `main` (live at https://marganetra.nikshith.cv) | Yes |
| Anything older, forks and copies hosted by others | No |

## Reporting a vulnerability

Please **don't open a public issue, discussion or pull request** for a security problem. Report it privately with
GitHub's private vulnerability reporting:
[Report a vulnerability](https://github.com/nikshith-nooka/Marga-Netra-AI/security/advisories/new)
(the repository's **Security** tab, then **Report a vulnerability**).

Include what you found, the steps to reproduce it, the browser and version, and what an attacker could do with it. You
should get a first reply within 7 days. Once a fix is ready, it is deployed and the advisory is published, with credit
if you want it.

## Scope

MargaNetra runs in the browser. It has no back end, no accounts and no API of its own; the Cloudflare Worker only serves
files and answers 404 or 301. Your alerts and feedback stay in the browser's IndexedDB and are not encrypted.

In scope:

- anything that could run script from text you type or store (alert summaries, places, search boxes, the help box)
- the Content Security Policy and other headers (`cloudflare/prepare.mjs`), the Worker (`cloudflare/worker.js`) and
  the service worker (`public/sw.js`): what they allow, redirect and cache
- the Your data export and delete (`src/services/localStore.ts`)
- dependencies

Out of scope:

- someone with access to the device or browser profile reading the stored alerts (not encrypted, by design)
- the public services the app calls (OpenFreeMap, EOX, NYC Open Data, Open-Meteo, Nominatim, Overpass)
- wrong forecasts; open a normal issue for those
