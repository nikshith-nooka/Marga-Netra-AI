# Publishing to Cloudflare

The live site is https://marganetra.nikshith.cv, a Cloudflare Workers static site named `nikshith-marga-netra`.
(The older `nikshith-marganetra` Worker on marganetra.nikshith.cv was left in place.)

```bash
npm install
npx wrangler@4 login     # once per computer, opens the browser
npm run deploy
```

`deploy` builds the app, prepares `.cloudflare/` and publishes it with `commit <hash>` as the deploy message
(check with `npx wrangler@4 deployments list --name nikshith-marga-netra`). Pushing to GitHub does not publish anything.
To look before publishing, run `npm run build`, `node cloudflare/prepare.mjs`, then `npx wrangler@4 dev --config .cloudflare/wrangler.json`.

| File | What it does |
|---|---|
| `prepare.mjs` | Copies `dist/`, splits files Cloudflare would refuse (over 25 MiB), writes the security and cache headers and the Wrangler settings |
| `worker.js` | Joins the split files again when a browser asks for one. A screen listed in `routes.js` gets the app; any other address (also /admin, /login) gets the app's not-found page with status 404; `/api/*` and missing files get a plain 404. Everything else is a plain file |
| `routes.js` | The app's addresses, the same list as `src/pages.ts` and `public/sitemap.xml` (checked by `tests/routes.test.ts`) |

**Domain:** `marganetra.nikshith.cv` (the address) has its own DNS record and reaches this Worker through the route `marganetra.nikshith.cv/*`; `marga-netra.nikshith.cv` is a Workers custom domain (`custom_domain: true` in the generated wrangler.json). The Worker answers `marga-netra.nikshith.cv` with a 301 to the same path on `marganetra.nikshith.cv`. A route `<host>/*` is added for each, because the zone's wildcard route `*.nikshith.cv/*` (the portfolio) would otherwise answer for them.

**Undo a bad release:** `npx wrangler@4 rollback --name nikshith-marga-netra`.
