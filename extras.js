// Compass beta add-ons: famous market scenarios for Replay, and friendly setting labels for Strategy Lab.
// Loaded as its own module so the main app does not need to change.
import { STRATEGIES } from './strategies.js';

export const SCENARIOS = [
  { id: 'volmageddon', sym: 'SPY', start: '2018-01-22', name: 'February 2018 volatility shock',
    desc: 'After a long, calm climb, US stocks dropped about 10% in two weeks in early February 2018 when volatility suddenly spiked.',
    practice: 'Notice how fast a calm market can turn. Where would your stop have been?' },
  { id: 'q42018', sym: 'SPY', start: '2018-09-20', name: 'Q4 2018 sell-off',
    desc: 'The S&P 500 slid almost 20% from late September to Christmas Eve 2018 on rate-hike and trade-war worries, then recovered in early 2019.',
    practice: 'Practice not buying every dip in a falling market, and spotting when selling pressure finally dries up.' },
  { id: 'covid', sym: 'SPY', start: '2020-02-12', name: 'COVID-19 crash (2020)',
    desc: 'Stocks hit a record high on February 19, 2020, then fell about a third in roughly five weeks, one of the fastest drops on record, before rebounding sharply.',
    practice: 'Would you sell into the panic, hold, or buy? Compare your result with simply holding.' },
  { id: 'meme', sym: 'GME', start: '2021-01-04', name: 'GameStop short squeeze (2021)',
    desc: 'Heavy short interest and a wave of retail buying sent GameStop up many times over in January 2021, followed by a collapse.',
    practice: 'Extreme moves punish big positions. Practice sizing small and deciding your exit before you enter.' },
  { id: 'bear2022', sym: 'QQQ', start: '2022-01-03', name: '2022 bear market',
    desc: 'Rising inflation and interest rates pushed tech-heavy stocks down for most of 2022, with sharp rallies along the way that faded.',
    practice: 'Spot the downtrend, and watch how many bounces fail. Trend-following tools earn their keep here.' },
  { id: 'svb', sym: 'KRE', start: '2023-03-01', name: 'Regional bank crisis (2023)',
    desc: 'Silicon Valley Bank failed on March 10, 2023, and regional bank stocks plunged as depositors worried about other banks.',
    practice: 'Watch how news-driven drops gap past stops. Gaps are why position size matters more than stop placement.' },
  { id: 'ai2023', sym: 'NVDA', start: '2023-05-15', name: 'AI chip boom (2023)',
    desc: "Nvidia's late-May 2023 earnings report triggered a huge gap up on demand for AI chips, and the trend kept running.",
    practice: 'What do you do after a big gap you did not own? Chase, wait for a pullback, or skip?' },
  { id: 'aug2024', sym: 'SPY', start: '2024-07-15', name: 'August 2024 sell-off',
    desc: 'A sharp global sell-off in early August 2024, linked to the unwinding of the yen carry trade and growth worries, reversed within weeks.',
    practice: 'Practice staying calm through a fast drop that turns around quickly.' },
  { id: 'tariff2025', sym: 'SPY', start: '2025-03-24', name: 'April 2025 tariff shock',
    desc: 'Sweeping tariff announcements on April 2, 2025 triggered a steep multi-day drop, followed by a sharp rebound when some tariffs were paused.',
    practice: 'Headline-driven markets whipsaw. Did your rules keep you out of trouble?' },
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let demo = true;
if (typeof document !== 'undefined') fetch('/api/status').then((r) => r.json()).then((s) => { demo = s.marketData !== 'alpaca'; }).catch(() => {});

function enhanceReplaySetup(form) {
  if (form.dataset.scenarios) return;
  form.dataset.scenarios = '1';
  const row = document.createElement('div');
  row.className = 'stack';
  row.innerHTML = `<div class="row"><label>Famous scenario <select data-scen>
      <option value="">None: I'll pick my own stock and date</option>
      ${SCENARIOS.map((s) => `<option value="${s.id}">${esc(s.name)} · ${s.sym}</option>`).join('')}
    </select></label></div><div class="muted" data-scen-desc style="font-size:13px"></div>`;
  form.prepend(row);
  const sel = row.querySelector('[data-scen]');
  sel.onchange = () => {
    const s = SCENARIOS.find((x) => x.id === sel.value);
    const out = row.querySelector('[data-scen-desc]');
    if (!s) { out.innerHTML = ''; return; }
    form.sym.value = s.sym;
    form.kind.value = 'daily';
    form.date.value = s.start;
    form.mystery.checked = false;
    out.innerHTML = `${esc(s.desc)}<br><b>Practice:</b> ${esc(s.practice)}`
      + (demo ? '<br><span class="warn">This site is in DEMO mode, so prices are simulated and won\'t match the real event. Add Alpaca keys to replay real history.</span>' : '');
  };
}

function relabelParams(form) {
  const key = form.strategy?.value;
  const labels = STRATEGIES[key]?.labels;
  if (!labels) return;
  form.querySelectorAll('input[name^="p_"]').forEach((input) => {
    const k = input.name.slice(2);
    const label = input.closest('label');
    const text = label?.firstChild;
    if (labels[k] && text?.nodeType === 3 && text.textContent.trim() !== labels[k]) text.textContent = labels[k] + ' ';
  });
}

if (typeof document !== 'undefined') new MutationObserver(() => {
  document.querySelectorAll('form[data-setup]').forEach(enhanceReplaySetup);
  document.querySelectorAll('form[data-bt]').forEach(relabelParams);
}).observe(document.body, { childList: true, subtree: true });
