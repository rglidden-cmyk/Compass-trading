# Release process

## Every change

1. `npm test` passes.
2. `npm run test:ui` passes (all suites that can run in the environment; note any that can't and why).
3. Docs updated in the same change: the authoritative doc for whatever changed (see docs/README.md), plus
   DECISIONS.md for decisions and MASTER_BACKLOG.md for status.
4. Bump `VERSION` in `api/status.js` for user-visible releases.
5. Commit with a clear message; push to `main` only when green.

## Deploying

- **Local / any Node host:** `npm start` (see SETUP.md).
- **Vercel:** importing the GitHub repository deploys automatically; environment variables go in Vercel's project
  settings, never in the repository. The Hobby plan is for personal, non-commercial use; commercial use needs Pro.
- **Public deployment requires the founder's explicit approval** (directive rule), as do announcements, contacting
  users, spending money and creating external accounts.

## Before the first public launch (checklist)

- [ ] Wedge decision recorded (docs/startup/INITIAL_WEDGE.md)
- [ ] Real-data run done and reproducible (B-01)
- [ ] Data rights resolved: bring-your-own-key shipped or Alpaca's written answer on file (B-02, B-15)
- [ ] Privacy policy and terms linked in the footer (B-14)
- [ ] `UPSTASH_REDIS_REST_URL/TOKEN` and `ADMIN_TOKEN` set, founder can read `/api/event`
- [ ] ASK caps set deliberately (`ASK_DAILY_LIMIT`, `ASK_GLOBAL_DAILY_LIMIT`)
- [ ] Founder's own browsers opted out of analytics
- [ ] Rollback plan: Vercel "Promote" a previous deployment, or redeploy the previous commit

## Rollback

On Vercel, promote the last good deployment from the dashboard. On a Node host, check out the previous tag and
restart. Browser state is versioned and migrated (`ui/state.js`), so rollbacks don't corrupt users' saved data as
long as schema changes stay backward-compatible.
