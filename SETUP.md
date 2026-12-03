# Compass setup guide

From a fresh computer to Compass running on real market data, plus a private test version on Vercel. Allow about 30 minutes. Every key here is free except Anthropic's, which is pay-as-you-go and optional.

> **Never paste a key into a chat, an email, a GitHub issue or a commit.** Keys go only in a file called `.env` on your computer, or in Vercel's environment-variable settings. If a key is ever exposed, regenerate it on the provider's website.

---

## Part 1. Get the code onto your computer

1. **Install Node.js 22 or newer** from nodejs.org (choose the LTS version). To check it worked, open a terminal (Mac: Terminal; Windows: PowerShell) and run:
   ```bash
   node --version
   ```
   It should print `v22` or higher.
2. **Install Git** from git-scm.com if `git --version` doesn't print a version.
3. **Get the latest Compass:**
   - If you already have the folder, go into it and pull:
     ```bash
     cd path/to/Compass-trading
     git pull
     ```
   - If not, clone it:
     ```bash
     git clone https://github.com/rglidden-cmyk/Compass-trading.git
     cd Compass-trading
     ```
4. **Install the test tools** (needed only for the accessibility test; the app itself has no dependencies):
   ```bash
   npm install
   ```

---

## Part 2. Get your keys

Do each one in your web browser and keep the tab open, because you'll copy the values into `.env` in Part 3.

### A. Alpaca: real prices, news and movers (free, recommended)
1. Go to **alpaca.markets** and sign up.
2. In the dashboard, make sure you're in **Paper Trading**. The switch is at the top left. Use paper keys only: Compass never places real orders, and paper keys can't touch real money.
3. Find **API Keys** on the right of the paper dashboard and click **Generate New Keys**.
4. Copy the **Key ID** and the **Secret Key**. The secret is shown only once; if you lose it, generate new keys.

### B. SEC contact: company financials (free, recommended)
There's no key to get. The SEC asks every app to identify itself, so you just provide your name and email, e.g. `Jane Doe jane@example.com`.

### C. FRED: macro regimes such as the yield curve, inflation and unemployment (free, recommended)
1. Go to **fred.stlouisfed.org**, then **My Account** (top right), and create an account.
2. Open **API Keys**, then **Request API Key**, describe your use (e.g. "personal research app"), and submit.
3. Copy the 32-character key.

### D. Anthropic: lets you ask the counsel questions (optional, paid)
1. Go to **console.anthropic.com** and sign in.
2. **First** go to **Settings → Limits** and set a low monthly spend limit (e.g. $5).
3. Open **API Keys**, click **Create Key**, and copy it.

Without this key, everything still works except typing questions to the counsel.

### E. Upstash: shared question limits across servers (optional, only for public hosting)
Skip this for a private test. If you later open Compass to other people on Vercel:
1. Go to **upstash.com** and create a free **Redis** database.
2. Open its **REST API** section and copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

---

## Part 3. Put the keys in `.env`

1. In the Compass folder, copy the template:
   - Mac or Linux:
     ```bash
     cp .env.example .env
     ```
   - Windows (PowerShell):
     ```powershell
     Copy-Item .env.example .env
     ```
2. Open `.env` in any text editor (VS Code, Notepad, TextEdit in plain-text mode).
3. Fill in the lines, with no quotes and no spaces around `=`:
   ```
   ALPACA_KEY_ID=PKXXXXXXXXXXXXXXXX
   ALPACA_SECRET_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   SEC_USER_AGENT=Jane Doe jane@example.com
   FRED_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   AI_PROVIDER=groq
   GROQ_API_KEY=gsk_xxxxxxxx
   ```
   For `FRED_API_KEY`, delete the `#` at the start of its line so it's switched on.
4. Save the file.

`.env` is listed in `.gitignore`, so Git will never upload it. To be sure, run `git status`: `.env` must **not** appear in the list.

---

## Part 4. Run Compass on real data

1. Start it:
   ```bash
   npm start
   ```
   You should see `Loaded settings from .env` and an address such as `http://localhost:3000`. Open that address in your browser.
2. **Check it's using real data:**
   - The orange "Prices, charts and news are simulated" banner should be gone, and the header badge should say **LIVE DATA · IEX**, not DEMO DATA.
   - Type `data center` in the command line. Every row should say **HISTORICAL**, with source **alpaca**, and the providers table should show Alpaca, SEC, FRED and (if you added it) Anthropic as **ON**.
   - Type `market regime`. You should now see macro labels, such as "Normal yield curve" or "Inflation easing".
3. **Train the machine-learning model on real prices.** Stop the server (Ctrl+C), then run:
   ```bash
   npm run train
   ```
   It downloads up to 10 years of daily bars for about 50 stocks and funds, trains, and prints the **out-of-sample** results. Copy that printout and send it to Claude if you'd like help reading it. An AUC of 0.52–0.56 is normal and honest; anything near 0.50 means no edge.
4. **Save the trained model to GitHub:**
   ```bash
   git add model.js
   git commit -m "Train the pooled ML model on real data"
   git push
   ```
5. **Run the tests** (optional, but they confirm everything still works on your machine):
   ```bash
   npm test
   npm run test:ui
   ```
   The browser tests need Chrome and Python with Playwright (`pip install playwright`). They always run on demo data, even with keys in `.env`.

---

## Part 5. Deploy a private test version to Vercel

The repository is ready for Vercel: the `api/` folder becomes serverless functions, everything else is served as static files, `vercel.json` applies the same security headers as `server.js`, and `.vercelignore` keeps tests, scripts and docs off the site.

### Option A. Vercel website (easiest)
1. Go to **vercel.com** and sign up with your **GitHub** account.
2. Click **Add New… → Project**, find **Compass-trading**, and click **Import**. If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to that repository.
3. On the configuration screen:
   - **Framework Preset:** `Other`
   - **Root Directory:** leave as `./`
   - **Build Command:** leave empty (there is no build step)
   - **Output Directory:** leave empty or default
   - **Install Command:** leave default
4. Open **Environment Variables** on the same screen and add each key from your `.env`, one per row:
   - `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `SEC_USER_AGENT`, `FRED_API_KEY`
   - `AI_PROVIDER=groq` and `GROQ_API_KEY` for ASK (free at console.groq.com), or `ANTHROPIC_API_KEY` (paid; keep your spend limit low)
   - For a test version, also set `ASK_DAILY_LIMIT=5` and `ASK_GLOBAL_DAILY_LIMIT=50`.
5. Click **Deploy**. After about a minute you get a link like `compass-trading-xxxx.vercel.app`.
6. **Set the Node version:** go to Project → **Settings**, open **Build and Deployment** (on older dashboards, **General**), find **Node.js Version**, choose **22.x**, and redeploy if it was different.
7. **Keep the test version private:** go to Project → **Settings → Deployment Protection** and turn on **Vercel Authentication** for all deployments. Only people logged into your Vercel team can open it. Alpaca's free data terms are meant for personal use, so don't share a public link showing their prices without reading those terms.
8. **Check it works:** open `https://your-link.vercel.app/api/status`. You should see `"marketData":"alpaca"` and `"macro":"fred"`, and no key values (keys never leave the server). Then open the site and run `data center`.

From now on, every `git push` to `main` redeploys automatically. Pushes to other branches create separate preview links, which is a good way to test changes before they reach `main`.

### Option B. Vercel command line
```bash
npm install -g vercel
vercel login
vercel                    # first time: link the folder to a new project; creates a preview deployment
vercel env add ALPACA_KEY_ID          # repeat for each key; choose Preview and/or Production
vercel --prod             # deploy to your production link
```

### On Vercel, keep in mind
- **Question limits:** each serverless instance counts questions on its own. For a shared test with several people, add the Upstash variables from Part 2E so the daily limits hold.
- **Logs:** if something returns an error, open Project → **Logs** (or **Deployments → the deployment → Functions**) to see the message.
- **Function time:** the counsel's server-side read takes under a second; the default Vercel function time limit is plenty.
- **Your data stays in the browser:** paper accounts, the research log and alerts are stored in each visitor's browser, not on Vercel.
- **Usage numbers and feedback:** add `ADMIN_TOKEN` (a long random string you make up, 16+ characters) to read them at `/api/event` with the header `Authorization: Bearer <your token>`. Without the Upstash variables, they reset whenever Vercel starts a new instance, so set Upstash before inviting testers. Open **Feedback** in the footer of your own browser and tick "Don't count my usage" so your testing doesn't count.

---

## Part 6. Troubleshooting

| Problem | Fix |
| --- | --- |
| Still says DEMO DATA locally | `.env` must be in the Compass folder itself, named exactly `.env` (not `.env.txt`), with no quotes around values. Restart `npm start`. |
| `Alpaca 401` or `403` | You copied live-trading keys, or the secret has a typo. Generate new **paper** keys. |
| `npm run train` says it needs real prices | `ALPACA_KEY_ID` / `ALPACA_SECRET_KEY` aren't set in `.env`. |
| FRED shows "n/a" | The `FRED_API_KEY` line still starts with `#`, or the key is wrong. Check `/api/macro` for the message. |
| Financials say "SEC unavailable" | Set `SEC_USER_AGENT` to a real name and email. The SEC also rate-limits; wait a minute and press Try again. |
| Vercel shows a blank page | Check the browser console. Usually a missing file means `.vercelignore` excluded something you added; don't put app files in `test/` or `scripts/`. |
| Vercel `/api/...` returns 500 | Project → Logs. Most often the Node version (set 22.x) or a missing environment variable. |
| A key was exposed | Regenerate it on the provider's site, update `.env` and Vercel, and redeploy. |

---

## Still needed from you

- The links for **ECC** and the **Department of Internal Affairs**, so they can be added as sources.
- After Part 4, the printout from `npm run train`, so the model's real-data results can be checked.

## If `git pull` fails ("untracked working tree files would be overwritten")

Your folder has files or commits that GitHub doesn't, often from a Claude Code session that didn't push. Run:

```
npm run sync
```

It saves your local commits on a `backup/<date>` branch and your changed or new files in the git stash, then
matches GitHub exactly. Your `.env` (keys) is never touched. Add `-- --dry` to see what it would do first.
