## What changed and why

## Checks
- [ ] `npm test` passes
- [ ] `npm run test:ui` passes (or only `ui_a11y` skipped where axe-core isn't installed)
- [ ] New time-series code has a truncation (no look-ahead) test
- [ ] No keys, `.env`, logs or personal data committed
- [ ] Any algorithm claim is from REAL data on the holdout, with the trials count (`research/trials.json`)
- [ ] `docs/PROGRESS.md` updated
