# Beta 0.8 decision log

One line per judgement call made during the beta 0.8 build.

- **Setup:** Ran on Windows with no Python; installed `uv` and ran the Playwright suites with system Chrome. The suites now read the Chrome path from `CHROME` (default unchanged: `/usr/bin/google-chrome`).
- **Step 1:** Split `app.js` mechanically by section, so the code moved verbatim. The only edits were imports/exports, `S` becoming a const that "Reset" mutates in place, and the command-line keys moving into `ui/cmdline.js`.
- **Step 1:** Pure logic that lived in the add-on modules moved to root modules with unit tests: `calendar.js` (from shell.js), `alerts.js` (from features.js), `themes.js` (from polish.js) and `scenarios.js` (from extras.js). `recolor()` was deleted along with the monkey-patch; its test now checks both themes' chart options.
- **Step 1, bug found in beta 0.7:** With the chart CDN reachable (real users), `polish.js` threw while patching the frozen `window.LightweightCharts`. Production therefore had no theme, density or alerts buttons, raw "?"/"↻" panel icons, and un-themed volume colours. The browser suites block the CDN, so they never saw it. The `makeChart()` factory fixes it. `test/ui_shots.py` now runs every screen with the CDN allowed and fails on console errors.
- **Hosting:** Per the owner, no Vercel. The code lives on GitHub (`rglidden-cmyk/Compass-trading`, branch `main`) and is pushed after each finished step; every Vercel deploy and verify step is skipped.
- **Step 2:** Week 1's "stop order" counts as any buy with an attached stop, since that is how the ticket places stops. Market and limit are counted by order type.
- **Step 2:** Every Strategy Lab run shows the in-sample vs out-of-sample check, so each run of the linked strategy counts as the split check. Week 7 also needs "Test on 10 stocks" with that strategy.
- **Step 2:** A scenario replay only counts if the learner kept the scenario's stock, daily kind and start date, and didn't switch to Mystery.
- **Step 2:** Journal notes count on `change` (when the field loses focus), not every keystroke, and only notes on fills that still exist.
- **Step 2:** "Reset paper account" keeps practice progress and prefs along with training, because they record learning, not money.
- **Step 3:** Contrast was fixed by changing token values only. Light theme: `--up` #00745f, `--down` #c62828, `--accent` #a04d06, `--blue` #1a5fd0, `--warn` #865a00, each at least 4.5:1 on every light surface including hover. Two new tokens: `--on-fill` (Buy/Sell label text: near-black on the dark theme's teal/red, white on the light theme's darker fills) and `--field-edge` (text-field borders at 3:1). Chart candles keep their TradingView colours, which already clear 3:1 as graphics.
- **Step 3:** Buttons with text labels keep their quiet hairline borders; WCAG 1.4.11 does not require a visible boundary when the label identifies the button. Text fields, which have no label inside them, got the 3:1 border.
- **Step 3:** The ▴/▾ CSS arrows were replaced by real `+`/`−` signs in the text. Arrows in `::before` are read inconsistently by screen readers, and they also leaked onto non-number labels such as "· done".
- **Step 3:** Clickable rows, tiles, week cards, pills and Explain terms are made keyboard-reachable in one module (`ui/keyboard.js`) rather than in each template. Table rows keep row semantics instead of becoming buttons.
- **Step 3:** Charts use `role="figure"` with the summary as `aria-label`, not `role="img"`, because the chart library renders a focusable attribution link inside. Replay summaries and tables only cover candles already shown, and Mystery sessions label points by day or time, never date.
- **Step 3:** axe-core is a dev dependency (`npm install`), used only by `test/ui_a11y.py`. The app still has no build step and no runtime dependencies.
- **Step 1:** The dev server's `/api/` and `/test/` source guard didn't work on Windows paths; it is now separator-agnostic.
