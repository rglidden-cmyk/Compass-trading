# Compass: guide for agents

Compass Verify tells prop firms, strategy marketplaces and traders whether a backtest's edge is real or luck. The repo
also holds the Compass trend-following algorithm and its forward paper record. Read this file first, then
`docs/PROGRESS.md` (newest entry first) and `git log -5`.

## Stack

- Plain ES modules, Node 22+, **zero runtime dependencies**, no framework, no build step. `axe-core` is the only dev dependency.
- Pages are static HTML at the repo root (`index`, `overview`, `lab`, `backtest`, `evidence`, `screen`, `report`,
  `privacy`, `terms`, `404`). Design system in `verify.css`; shell, palette and page scripts in `ui/`.
- API: `api/verify.js` (public Vercel function), `api/market.js` (local only, Alpaca keys stay on the server).
- `server.js` is the local server and mirrors Vercel's headers. It serves only an allow-list of files: a new asset type
  or JSON file must be added there (`TYPES`, `PUBLIC_JSON`).

## Commands

```bash
npm install
npm start            # http://localhost:3000
npm test             # unit tests (node --test), about 5 s; 112 pass today
npm run test:ui      # Playwright suites test/ui_*.py (pages, verify, a11y) against a temp server; needs Python + Chrome (set CHROME)
npm run test:ui -- pages   # one suite
```

Run `npm test` before you change anything and again before you push. Run `npm run test:ui` for any UI change.

## Deployment

- Vercel project `compass-trading` (team UPREP Hacks), production at https://compass-trading-kappa.vercel.app.
  It deploys from `main`; PR branches get preview deployments. No build or install step (`vercel.json`).
- `.vercelignore` keeps tests, scripts, docs, `server.js` and `api/market.js` out of the deploy.
- The Content-Security-Policy lives in **both** `vercel.json` and `server.js`. Change them together.
- Never change production settings, env vars, domains or the Vercel project without Rowen's go-ahead.

## Hard rules

- **No runtime dependencies, no CDNs, no third-party hosts.** CSP is `script-src 'self'`: no inline scripts or
  handlers. Fonts are self-hosted in `vendor/fonts/` with their licence.
- **Don't touch the algorithm or the evidence** unless the task is explicitly about them: `portfolio-trend.js`,
  `quant.js`, `quant31.js`, `stats.js` formulas, `verify.js` verdict logic, `scripts/_books.mjs`, and everything in
  `research/`. The champion must stay byte-identical. New ideas become pre-registered challengers, never edits
  (see `docs/ALGO_IMPROVEMENT_PLAYBOOK.md`).
- **Don't edit `.github/workflows/`.** The paper Action commits `research/paper.json` and `research/trials.json` daily.
- **Never invent data.** No fake customers, prices or performance. Demo data is labelled SIMULATED. Numbers about the
  algorithm come only from `research/*.json` via `ui/fmt.js` `records()`.
- **Never commit keys or `.env`.** Keys live in `.env` locally, in Vercel env vars, or in GitHub Actions secrets.
  Market prices are never stored in the repo (data licence).
- No formulas on the website (they live in the README and `docs/`). No Markets page (removed on purpose). No real
  orders and no investment advice; keep the footer disclaimer.
- `ui/catalog.js` must match `scripts/_books.mjs`; a unit test enforces it.
- New time-series code needs a truncation (no look-ahead) test.

## UI conventions

- Use the tokens and components in `verify.css`; don't add one-off colours or fonts.
- Check every change at 320, 390, 768, 1024, 1280 and 1440 px: no horizontal scroll, no content cut off, no layout
  shift while loading.
- Accessibility must pass the axe audit (`test/ui_a11y.py` fails on serious or critical issues). Every control works by
  keyboard with a visible focus ring. `.sr` is the screen-reader-only class; don't reuse the name.
- Respect `prefers-reduced-motion` and the site's own "Reduce motion" setting (`calm` class on `<html>`).
- When you fix a layout bug, add a Playwright assertion that fails without the fix (see recent `ui_pages.py` and
  `ui_verify.py` checks).

## Git and pull requests

- Work on a `claude/...` branch and open a **draft** PR against `main`. Never push to `main` directly; Rowen merges.
- Fill in `.github/pull_request_template.md`: "What changed and why" as short bullets in plain English, then the
  checks with real results (test counts, which suites ran).
- Say what was left alone, for example "No changes to the algorithm, the evidence, `research/`, `api/` or the workflows."
- Update `CHANGELOG.md` (newest first, user-facing wording) for site changes, and `docs/PROGRESS.md` for algorithm,
  research or deployment changes.

## Writing style

Plain English for a non-specialist: short sentences, say what the person sees ("the table fits a 390px phone"), not
the implementation. Match the existing CHANGELOG and PR descriptions.
