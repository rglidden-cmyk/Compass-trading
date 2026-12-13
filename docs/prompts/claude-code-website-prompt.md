# Prompt for Claude Code: finish the Compass website (night style, 3D, interactive)

> **Note (13 December 2026).** This is the brief from 4 December 2026, kept as it was given. The site has moved on
> from it in places: the hero is now a night chart of depth contours and soundings instead of a field of characters,
> and headings surface word by word instead of scrambling. Where this brief and the site differ, the site and
> `CHANGELOG.md` are current.

Paste everything below this line into Claude Code, opened in the `Compass-trading` folder.

---

You are working in my repository **rglidden-cmyk/Compass-trading** (Compass: a strategy-verification tool that tells
prop firms, strategy marketplaces, copy-trading apps and traders whether a backtest's edge is real or luck). Your job
is to take the website from "good" to **world-class**: a black, cinematic, 3D, highly interactive marketing site and a
matching set of app pages. Work through every phase below, check your work in a real browser at several screen sizes,
run all tests, and commit. Do not stop after the first thing that works.

## 0. Read first (do not skip)

1. Read `README.md`, `CHANGELOG.md`, `docs/PROGRESS.md`, `package.json`, `server.js`, `vercel.json`, `verify.css`,
   every file in `ui/`, every `*.html` page, and every file in `test/`.
2. Run `npm install`, `npm test` and `npm run test:ui` before changing anything, and note the results.
3. Start the site with `npm start` and look at every page at 1440×900 and 390×844 before you design anything.

## 1. Rules you must not break

- **No new runtime dependencies. No CDNs.** The site is plain ES modules served under a strict Content-Security-Policy
  (`script-src 'self'`, no inline scripts, no third-party hosts). Everything must be self-hosted. Dev dependencies for
  testing are fine. If you add a font, put the `.woff2` files in `vendor/fonts/` with their open-source licence file
  and load them with `@font-face`.
- **Never invent data.** No fake customers, testimonials, logos, user counts, prices or performance. Anything generated
  for illustration must be visibly labelled **SIMULATED** or "Illustration". Every number about Compass's own
  algorithm must come from the published records in `research/*.json` (loaded through `ui/fmt.js` `records()`).
- **Don't touch the algorithm or the evidence.** Do not edit `portfolio-trend.js`, `quant31.js`, `quant.js`,
  `stats.js` formulas, `verify.js` verdict logic, `scripts/_books.mjs`, or anything in `research/` except reading it.
  The frozen champion must stay byte-identical. Do not change the GitHub Actions workflows.
- **No real orders, no investment advice.** Keep the disclaimer in the footer.
- **No formulas on the website.** Equations live only in the README and `docs/`. Explain everything on the site in
  plain English.
- **No Markets page.** It was removed on purpose; do not bring it back.
- **Own identity.** The style below is inspired by modern AI-infrastructure landing pages (black, glowing character
  fields, silver 3D objects, scramble-in type). Do **not** copy any other company's logo, name, wording, images,
  videos or code. Compass keeps its compass logo, its name and its own words.
- **Never put API keys in code or commits.** Keys only live in `.env` (git-ignored).
- Accessibility must keep passing: the axe audit in `test/ui_a11y.py` fails CI on any serious or critical issue.
- Respect `prefers-reduced-motion` and the site's own "Reduce motion" setting (the `calm` class on `<html>`): every
  animation must stop and the page must stay fully readable and usable.

## 2. What exists now (so you build on it, not around it)

- **Pages:** `index.html` (landing), `overview.html` (command center), `lab.html` (strategy laboratory),
  `backtest.html` (backtest workspace), `evidence.html` (all tests, historical vs forward), `screen.html`
  (checker: one strategy, 200 at once, track forward), plus `report.html` (signed certificate), `privacy.html`,
  `terms.html`.
- **Shared code:** `verify.css` (design tokens and all components, with a "night style" block at the end),
  `ui/shell.js` (floating nav, settings, Ctrl+K command palette, footer), `ui/fmt.js` (helpers, `records()`,
  `marketStatus()`), `ui/catalog.js` (strategy catalog that must match `scripts/_books.mjs`; a test enforces it),
  `ui/render.js`, page scripts `ui/landing.js`, `ui/overview.js`, `ui/lab.js`, `ui/backtest.js`,
  `ui/evidence.js`, `ui/verify-page.js`, workers `verify.worker.js` and `ui/backtest.worker.js`.
- **Landing today:** a glowing character-field hero with a scramble-in headline, a silver 3D compass tile that turns
  as you scroll, an animated "lucky pick" film, an exploded 3D "How It Works" stack, setup tabs with a terminal,
  interactive feature cards (live batch screen, live report, challenge sliders, luck slider, hash chain), an
  accordion, our own results, paraphrased research findings, benchmarks, FAQ and a closing section.

## 3. Fix first: the compass card

The silver compass tile (`#tile` in `index.html`, styled by `.mx-tile` in `verify.css`, moved by `ui/landing.js`)
and the top slab of the 3D stack (`.slab.s4`) look unfinished. Rebuild them so they look like a **machined, brushed-
aluminium tile with an engraved compass**:

- A square tile with large rounded corners (about 22% radius), a bevelled edge (a bright 1–2px top-left highlight and
  a darker bottom-right edge), a soft contact shadow underneath and a faint violet glow behind it.
- A brushed-metal surface made with layered gradients (a conic or linear sheen plus very fine horizontal grain). No
  blurry diagonal stripes.
- The compass emblem **engraved into** the surface: an inner shadow on the top-left and a highlight on the
  bottom-right of every cut so it reads as recessed. A ring, a four-point needle with one darker half, and a small
  centre pin. It must be crisp at 1×, 2× and 3× pixel density (use SVG).
- A **specular highlight** that slides across the metal as the tile rotates or the pointer moves, driven by CSS custom
  properties set from JavaScript (for example `--lx`, `--ly`).
- Real thickness: give the tile visible side faces (a pseudo-element or extra element with `transform-style:
  preserve-3d`) so that when it rotates it looks like a slab, not a flat card.
- Motion: it turns with scroll (as now) and also leans toward the pointer, with easing (lerp each frame, no jumps).
  On touch screens it reacts to scroll only. With reduced motion it sits still, square-on.
- Use the same metal and emblem for the top layer of the How It Works stack, so the two match.

## 4. The look: tokens and type

Update the tokens in `verify.css` (keep the variable names the app pages use) and make every page share them.

- **Colours.** Background pure black `#000`; raised surfaces `#0a0a0c`, `#0d0e12`, `#131418`; hairlines
  `rgba(255,255,255,.08–.14)`. Text `#ffffff` for headings, `#d4d4d8` for body, `#a1a1aa` and `#828288` for muted.
  One accent family: violet `#B19FFF` (glows, highlights, focus rings), with a warm peach `#FF9367` used sparingly for
  code and data, a green `#27C93F` only for "live / ok" dots, and red `#ef4444` only for problems. Gains and losses
  keep green/red and always carry a + or − sign as well.
- **Type.** A clean geometric sans for everything (self-host **Geist**, OFL, if you can get the files; otherwise keep
  the vendored Plus Jakarta Sans) and a monospace for labels, numbers, code and buttons (self-host **Geist Mono**, or
  keep IBM Plex Mono). Headlines: weight 300–400, letter-spacing −0.035em, line-height 1.05, Title Case, fluid sizes
  with `clamp()` (hero up to about 6.5rem, section titles up to about 3.75rem). Small labels: monospace, uppercase,
  letter-spacing 0.14–0.18em. Body text 16–20px, line-height 1.55.
- **Shapes.** Cards 12–16px radius with a 1px hairline and a very subtle top-to-bottom gradient. Buttons are white
  rectangles with 4px radius, black uppercase monospace text and a "›" chevron; secondary buttons are outlined.
- **Navigation.** A floating, rounded, blurred bar inset from the window edge: logo left, three links, a white primary
  button on the right, and a menu button that opens a full-width numbered menu (01, 02, 03…) on small screens.

## 5. The landing page, section by section

Keep the order and make each section feel cinematic. Every interactive element must also work with the keyboard.

1. **Hero.** Full-height. A canvas field of small monospace characters (digits, %, $, #, +, −, =, brackets) lit by a
   violet glow that drifts slowly and eases toward the pointer; characters flicker more where the glow is strongest.
   Mono eyebrow ("Open source · Research only"), the scramble-in headline "Backtests That Tell The Truth.", one
   sentence, a white "Check a backtest ›" button, a copyable `npm start` chip with a copy icon, and a mono
   "Tested on 50 ETFs · 17 versions · 1996–2026" row (computed from the records). Add a slow parallax: the field moves
   at a different speed from the text as you scroll.
2. **Compass card + "Scroll to continue".** The rebuilt tile from section 3, pinned while you scroll so it turns
   through about 60° and scales up, with small monospace glyph groups in the corners of its frame.
3. **The film: "Strategies That Look Great Until They Don't."** The 40-random-strategies animation in a framed
   panel, with a Play/Pause pill, side captions, and a scrubber: dragging it moves the dashed "now" line so the user
   can watch the luckiest path fall apart. Clearly labelled as an illustration.
4. **What Compass is.** One big sentence and a short paragraph.
5. **How It Works.** The exploded isometric stack: Layer 4 Verdict (metal tile), Layer 3 Luck correction (glowing
   network), Layer 2 Data and look-ahead checks (violet grid of equity paths), Layer 1 Your returns (terminal with
   sample CSV in peach). Pin the section while the stack explodes from closed to open as you scroll; keep it centred.
   Pointer steers the stack in 3D. Hovering or focusing a layer card lifts its slab and dims the rest, and the other
   way round. Add thin connector lines from each slab to its card.
6. **Set Up In Three Steps.** Tabs (Install, Run, Check) over a terminal window with traffic-light dots, a Copy
   button, and a typewriter effect that types the commands and then prints the output. Three numbered step cards.
7. **Catch What Backtests Hide.** The interactive feature cards (keep all of them working, they call the real engine
   in a Web Worker on SIMULATED samples): live batch screen with a verdict bar and top five; report JSON per sample;
   files card; prop-challenge bars with sliders; luck-correction slider; "stays on this machine"; the hash chain with
   "Add a day" and "Edit day 2". Make every card tilt toward the pointer with a moving spotlight, and animate numbers
   when they change (count-up, no layout shift). The grid must have no empty cells at any width.
8. **One Check For Every Kind Of Desk.** The accordion (prop firms, marketplaces, copy-trading, communities,
   students, your own backtest). Add a small animated illustration on the right that changes with the open item.
9. **Tested On Our Own Algorithm First.** Three big-number cards from the records (holdout Sharpe, backcast worst
   drop, cross-market Sharpe) with the honest caption under each. Numbers count up when they scroll into view.
10. **What The Research Says.** The five paraphrased findings (keep "(paraphrased)"). Make it an auto-scrolling
    marquee of cards that pauses on hover and focus and has previous/next controls. No real or invented people quotes.
11. **Benchmarks.** Strategy zoo "0/15" and the best rule's before → after Sharpe, from `research/zoo.json`.
12. **FAQ.** Accordion rows with "Show answer +" / "Hide answer −", animated height, one open at a time.
13. **Closing.** "( Let's find out )" tag, "Let's See What's Real.", a dictionary-style definition card for
    "back·test", the white button, and a glow rising from the bottom edge.
14. **Footer.** Three link columns, "Research with AI" buttons (ChatGPT, Claude, Perplexity search links about the
    GitHub repo), the logo, the disclaimer, Terms and Privacy.

Everywhere: section headings unscramble when they scroll into view; content fades and rises in (once); a thin violet
progress line at the top of the window shows how far down the page you are. Use `IntersectionObserver` and
`requestAnimationFrame`; never animate layout properties; pause all canvases and loops when off-screen or when the
tab is hidden.

## 6. Make the app pages match

Restyle `overview.html`, `lab.html`, `backtest.html`, `evidence.html`, `screen.html`, `report.html`,
`privacy.html` and `terms.html` with the same tokens, nav, buttons, cards and type. They are tools, so keep them
dense and readable: no giant headlines, but the same black surfaces, hairlines, mono labels, violet focus and hover
states, and card tilt only where it doesn't get in the way (not on tables or forms). Specifically:

- **Overview:** market tiles (real data only when keys exist, otherwise "not connected"), forward-record metrics that
  say "needs N days" until there is enough data, allocation donut with hover and keyboard focus, exposure bars.
- **Strategies (lab):** list on the left, research page on the right with tabs; no equations.
- **Backtest:** keep in-sample and out-of-sample separate and the SIMULATED banner when there is no data.
- **Evidence:** keep "Historical" and "Forward" visually distinct; clickable bars and zoo rows.
- **Screening:** the drop zones should glow violet on drag-over; the results table stays sortable and filterable.

## 7. Quality bar

- Lighthouse on the landing page (desktop): Performance ≥ 90, Accessibility 100, Best Practices 100. Keep total
  JavaScript for the landing page under about 150 KB uncompressed, excluding the worker.
- 60 fps scrolling on a mid-range laptop: one `requestAnimationFrame` loop per canvas, `will-change` only where
  needed, `transform`/`opacity` only.
- No horizontal scroll at 320, 390, 768, 1024, 1440 and 1920 px wide.
- Visible focus states everywhere; every control reachable and usable by keyboard; images and canvases have text
  alternatives; contrast meets WCAG AA.
- No console errors on any page.

## 8. Tests and checks

- Keep every existing test passing. Update `test/ui_pages.py` for any changed IDs and add checks for the new
  interactions (compass tile responds to scroll, stack explodes, film scrubber, typewriter terminal, marquee
  controls, count-up numbers reach their final values).
- `npm test` (unit), `npm run test:ui` (browser suites including the axe audit).
- Take screenshots of every page at 1440 and 390 wide, look at them yourself, and fix anything that looks off before
  you finish. Replace the screenshots in `docs/img/` that the README uses.

## 9. Docs and commit

- Update `README.md` ("The platform" section and screenshots) and `CHANGELOG.md` with what changed. Don't add
  formulas to the website; the README's math section stays.
- Commit in logical steps with clear messages, push to `main`, and make sure the GitHub Actions run passes.

## 10. When you finish, report

1. What changed, page by page. 2. How the compass card was rebuilt. 3. New interactions. 4. Files added or removed.
5. Dependencies added (should be none at runtime). 6. Test and Lighthouse results. 7. Anything you could not do and
why. 8. Commit hashes.
