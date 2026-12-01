// Compass shell: market strip under the header and a terminal-style status bar with the US market session clock.

const STRIP = [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100'], ['DIA', 'Dow 30'], ['IWM', 'Russell 2000'], ['TLT', '20Y+ Treasuries'], ['GLD', 'Gold'], ['XLE', 'Energy'], ['XLK', 'Tech']];

// NYSE full-day closures and 1:00 pm early closes. Source: NYSE holiday calendar; re-check each year.
export const HOLIDAYS = new Set([
  '2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
]);
export const EARLY_CLOSE = new Set(['2025-07-03', '2025-11-28', '2025-12-24', '2026-11-27', '2026-12-24', '2027-11-26']);
const nyDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

const nyParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** US equity session for a moment in time (regular hours 9:30-16:00 ET, pre 4:00, after until 20:00), with NYSE holidays and early closes. */
export function marketSession(date = new Date()) {
  const p = Object.fromEntries(nyParts.formatToParts(date).map((x) => [x.type, x.value]));
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
  const clock = `${p.hour}:${p.minute}:${p.second} ET`;
  const until = (m) => { const d = m - mins; return d >= 60 ? `${Math.floor(d / 60)}h ${d % 60}m` : `${d}m`; };
  if (weekend) return { state: 'closed', label: 'Closed for the weekend', clock };
  const day = nyDate.format(date);
  if (HOLIDAYS.has(day)) return { state: 'closed', label: 'Closed for a market holiday', clock };
  const close = EARLY_CLOSE.has(day) ? 780 : 960;
  const early = close === 780 ? ' (early close 1:00 ET)' : '';
  if (mins >= 570 && mins < close) return { state: 'open', label: `Market open · closes in ${until(close)}${early}`, clock };
  if (mins >= 240 && mins < 570) return { state: 'pre', label: `Pre-market · opens in ${until(570)}${early}`, clock };
  if (mins >= close && mins < 1200) return { state: 'after', label: `After hours · ends in ${until(1200)}`, clock };
  return { state: 'closed', label: mins < 240 ? `Closed · pre-market in ${until(240)}` : 'Closed · opens 9:30 ET', clock };
}

const fmt = (x) => (x == null ? '—' : x.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function buildStrip() {
  const header = document.querySelector('.top');
  if (!header || document.querySelector('.strip')) return;
  const strip = document.createElement('div');
  strip.className = 'strip';
  strip.setAttribute('aria-label', 'Market overview');
  strip.innerHTML = STRIP.map(([s, n]) => `<button type="button" class="strip-item" data-strip="${s}" title="${n}: open chart"><b>${s}</b><span data-px>—</span><span data-ch></span></button>`).join('');
  header.after(strip);
  const pin = () => { strip.style.top = header.offsetHeight + 'px'; };
  pin();
  window.addEventListener('resize', pin);
  strip.onclick = (e) => {
    const b = e.target.closest('[data-strip]');
    const cmd = document.getElementById('cmd');
    const form = document.getElementById('cmdForm');
    if (!b || !cmd || !form) return;
    cmd.value = `${b.dataset.strip} GP`;
    form.requestSubmit();
  };
}

async function refreshStrip() {
  const strip = document.querySelector('.strip');
  if (!strip) return;
  try {
    const r = await fetch('/api/market?fn=snapshots&symbols=' + STRIP.map((x) => x[0]).join(','));
    const d = await r.json();
    for (const s of d.snapshots || []) {
      const el = strip.querySelector(`[data-strip="${s.symbol}"]`);
      if (!el) continue;
      const ch = s.prevClose ? (s.price / s.prevClose - 1) * 100 : null;
      el.querySelector('[data-px]').textContent = fmt(s.price);
      const c = el.querySelector('[data-ch]');
      c.textContent = ch == null ? '' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(2)}%`;
      c.className = ch == null ? '' : ch >= 0 ? 'pos' : 'neg';
    }
  } catch { /* strip stays as it was */ }
}

let dataMode = 'demo';
function buildStatus() {
  if (document.querySelector('.statusbar')) return;
  const bar = document.createElement('div');
  bar.className = 'statusbar';
  bar.innerHTML = '<span class="sb-session"><i class="dot"></i><span data-sess></span></span><span class="mono" data-clock></span><span data-src></span><span class="sb-right"><kbd>/</kbd> command <kbd>?</kbd> lesson <kbd>Alt</kbd>+<kbd>1-3</kbd> modes</span>';
  document.body.appendChild(bar);
  document.body.classList.add('has-statusbar');
}
function tickStatus() {
  const bar = document.querySelector('.statusbar');
  if (!bar) return;
  const s = marketSession();
  bar.dataset.state = s.state;
  bar.querySelector('[data-sess]').textContent = s.label;
  bar.querySelector('[data-clock]').textContent = s.clock;
  bar.querySelector('[data-src]').textContent = dataMode === 'alpaca' ? 'Live data · IEX' : 'Demo data · simulated prices';
}

if (typeof document !== 'undefined') {
  buildStrip();
  buildStatus();
  tickStatus();
  refreshStrip();
  fetch('/api/status').then((r) => r.json()).then((s) => { dataMode = s.marketData; tickStatus(); }).catch(() => {});
  setInterval(tickStatus, 1000);
  setInterval(refreshStrip, 30000);
}
