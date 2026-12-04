# Setup

## Run the checker

1. Install Node 22 or newer (`node -v`).
2. In the project folder: `npm install`, then `npm start`.
3. Open http://localhost:3000.

Checking and screening strategies needs no keys.

## Real data for the algorithm

1. Copy `.env.example` to `.env`. On Windows: `copy .env.example .env`, then `notepad .env`.
2. Fill in `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY` from alpaca.markets → Paper Trading → API Keys.
   - Use no spaces and no quotes.
   - Never paste keys into a chat.
3. Run `npm run train-quant`. It should print **REAL DATA**.
4. Run `npm run holdout` once.

## Editing `.env` safely

Edit `.env` only in Notepad (`notepad .env`), one `NAME=value` per line, and save. Don't use `>>` in Windows
PowerShell 5.1 to add lines: it writes UTF-16 text, which corrupts the file (often the key on the line before). If
that happened, the scripts warn about it: open `.env` in Notepad, delete any line that looks spaced out
(`V E R I F Y …`), check the line before it is just the key, retype the lost line, and save.

Optional keys: `TIINGO_API_KEY` (free, longer price history for `npm run data`, `zoo` and `backcast`) and
`VERIFY_SIGNING_SECRET` (any long random string, for signed certificates).

## The API for firms and platforms

Set `VERIFY_API_KEYS` (comma-separated keys you hand out) and `VERIFY_SIGNING_SECRET` (any long random string) in
`.env` locally, or in Vercel → Settings → Environment Variables. Deploying publicly needs your decision; nothing
deploys automatically.

## If `git pull` fails ("untracked working tree files would be overwritten")

Run `npm run sync`. It saves local commits on a `backup/<date>` branch and local files in the git stash, then
matches GitHub exactly. It never touches `.env`. Add `-- --dry` to preview what it would do.

If git opens a text editor (Vim) during a pull: press **Esc**, type `:cq`, press **Enter**, then run `npm run sync`.
To stop that editor from opening on pulls: `git config --global pull.ff only`.
