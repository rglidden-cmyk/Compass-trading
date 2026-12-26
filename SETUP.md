# Setup

## Run the site locally

1. Install Node 22 or newer (`node -v`).
2. In the project folder: `npm install`, then `npm start`.
3. Open http://localhost:3000 (set `PORT` to use another port).

Checking and screening strategies needs no keys. The site has no runtime dependencies and loads nothing from other
servers.

## Tests

```bash
npm test
```

```bash
npm run test:ui
```

`npm test` runs the unit tests, including the fingerprint test that fails if any registered version of the algorithm
changes. `npm run test:ui` runs the browser tests (every page, the checker, and an accessibility audit). It needs
Python with Playwright and Chrome (set `CHROME` if Chrome isn't at `/usr/bin/google-chrome`), and starts its own
server. GitHub runs both on every push and pull request.

## Keys

Copy `.env.example` to `.env` (on Windows: `copy .env.example .env`, then `notepad .env`). `.env` is git-ignored, so
keys never reach GitHub. Never paste keys into code, commits or a chat.

| Key | Free from | Needed for |
| --- | --- | --- |
| `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` | alpaca.markets → Paper Trading → API Keys | The paper record, `portfolio`, `robustness`, `data`, and the single-fund commands |
| `TIINGO_API_KEY` | tiingo.com | Long history: `explore`, `timing-luck`, `backcast`, `crosscheck`, `zoo --long`, `data`; the `carry` book |
| `VERIFY_API_KEYS` | You choose them | Optional: API keys you hand out for `POST /api/verify` |
| `VERIFY_SIGNING_SECRET` | Any long random string | Optional: signs certificates and share cards so they can't be forged |

Use no spaces and no quotes, one `NAME=value` per line. Tiingo's free plan allows about 50 requests an hour, and each
exploration uses about 26, so allow an hour between runs.

### Editing `.env` safely on Windows

Edit `.env` only in Notepad (`notepad .env`) and save. Don't use `>>` in Windows PowerShell 5.1 to add lines: it
writes UTF-16 text, which corrupts the file (often the key on the line before). If that happened, the scripts warn
about it. Open `.env` in Notepad, delete any line that looks spaced out (`V E R I F Y …`), check the line before it
is just the key, retype the lost line, and save.

### Behind a proxy

In a sandbox that routes traffic through a proxy (such as a cloud coding session), Node's built-in `fetch` ignores
`HTTPS_PROXY` unless told otherwise. Prefix commands with `NODE_USE_ENV_PROXY=1`, for example
`NODE_USE_ENV_PROXY=1 npm run explore`.

## Research commands

What each one does, what it needs and what it writes is in
[docs/RESEARCH_PROTOCOL.md](docs/RESEARCH_PROTOCOL.md#running-the-commands). The one-shot tests (`portfolio`,
`backcast`, `crosscheck`) have already been run and refuse to run again without `--force`.

## Deployment

The site is deployed on Vercel (project `compass-trading`). Every push to `main` deploys to production, and every
pull request gets a preview. Changes go through a pull request, merged once the `test` and `python-client` checks
pass.

For the API, set `VERIFY_API_KEYS` and `VERIFY_SIGNING_SECRET` in Vercel → Settings → Environment Variables.

The public site serves no market data: `.vercelignore` keeps `api/market.js`, the scripts, the tests and the docs out
of the deployment. Pages that would use live prices run on simulated prices there and label them. Locally, `npm start`
with Alpaca keys in `.env` gives real prices.

## GitHub Actions

| Workflow | When | What |
| --- | --- | --- |
| `test.yml` | Every push and pull request | Unit tests, browser tests, the Python client |
| `paper.yml` | Weekdays 22:23 UTC, retries at 01:23 and 09:23; hourly in market hours; quarterly | Books the forward paper record and commits `research/paper.json`; a live look in the run summary; the quarterly retrain |

The paper record needs two repository secrets (GitHub → Settings → Secrets and variables → Actions):
`ALPACA_KEY_ID` and `ALPACA_SECRET_KEY`. Without them the job skips itself.

**If the paper record stops growing:** the Overview and Evidence pages say "The record is behind" once a closed
trading day has gone unbooked for five hours. Open the latest "paper record" run under Actions. "Alpaca rejected the keys"
means the keys were revoked or regenerated. Generate new keys on alpaca.markets, then update both secrets. The next
run books the whole gap as one step, holding the last weights throughout. The record stays continuous, but nothing
rebalances during the gap, and the gap stays visible in the dates.

## If `git pull` fails ("untracked working tree files would be overwritten")

Run `npm run sync`. It saves local commits on a `backup/<date>` branch and local files in the git stash, then
matches GitHub exactly. It never touches `.env`. Add `-- --dry` to preview what it would do.

If git opens a text editor (Vim) during a pull: press **Esc**, type `:cq`, press **Enter**, then run `npm run sync`.
To stop that editor from opening on pulls: `git config --global pull.ff only`.
