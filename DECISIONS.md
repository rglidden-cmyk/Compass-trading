# Beta 0.8 decision log

One line per judgement call made during the beta 0.8 build.

- **Setup:** Ran on Windows with no Python; installed `uv` and ran the Playwright suites with system Chrome. The suites now read the Chrome path from `CHROME` (default unchanged: `/usr/bin/google-chrome`).
- **Step 1:** Split `app.js` mechanically by section, so the code moved verbatim. The only edits were imports/exports, `S` becoming a const that "Reset" mutates in place, and the command-line keys moving into `ui/cmdline.js`.
- **Step 1:** Pure logic that lived in the add-on modules moved to root modules with unit tests: `calendar.js` (from shell.js), `alerts.js` (from features.js), `themes.js` (from polish.js) and `scenarios.js` (from extras.js). `recolor()` was deleted along with the monkey-patch; its test now checks both themes' chart options.
- **Step 1, bug found in beta 0.7:** With the chart CDN reachable (real users), `polish.js` threw while patching the frozen `window.LightweightCharts`. Production therefore had no theme, density or alerts buttons, raw "?"/"↻" panel icons, and un-themed volume colours. The browser suites block the CDN, so they never saw it. The `makeChart()` factory fixes it. `test/ui_shots.py` now runs every screen with the CDN allowed and fails on console errors.
- **Step 1:** The dev server's `/api/` and `/test/` source guard didn't work on Windows paths; it is now separator-agnostic.
