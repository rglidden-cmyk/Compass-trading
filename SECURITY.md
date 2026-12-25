# Security

## Keys and secrets

- API keys (Alpaca, Tiingo) live only in `.env` on your own computer, which git ignores, or in GitHub Actions
  repository secrets. They are never committed, logged or printed.
- `npm run sync` never touches `.env`.

## Data handling

- Files checked on the website are processed in the browser and never uploaded.
- There are no analytics and no cookies.
- The page runs under a strict Content Security Policy: scripts only from the site itself, and no third-party
  scripts, fonts or CDNs.
- The server only serves known page files. The only JSON files it serves are Compass's own published research
  records (`research/holdouts.json`, `research/paper.json`).
- Market prices are never stored in the repository, because the data licence restricts redistribution.

## Trading

Compass never places real orders. The algorithm and the paper record are research and paper trading only.

## Reporting a problem

Please open a private security advisory on GitHub (**Security** tab → **Report a vulnerability**) instead of a
public issue. Include steps to reproduce, and we will reply as soon as we can.
