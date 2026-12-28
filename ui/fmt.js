// Formatting and small shared helpers. Numbers use fixed precision and an explicit sign where direction matters,
// so colour is never the only cue.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fin = (x) => typeof x === 'number' && Number.isFinite(x);
export const num = (x, d = 2) => (fin(x) ? x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
export const pct = (x, d = 1) => (fin(x) ? `${(x * 100).toFixed(d)}%` : '—');
/** The luck check needs 95%, so it is never rounded up: 94.8% is not a pass, and nothing is 100% sure. */
export const luckPct = (x) => (fin(x) ? `${Math.min(99, Math.floor(x * 100 + 1e-9))}%` : '—');
export const spct = (x, d = 1) => (fin(x) ? `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%` : '—');
export const snum = (x, d = 2) => (fin(x) ? `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}` : '—');
export const tone = (x) => (!fin(x) || x === 0 ? '' : x > 0 ? 'pos' : 'neg');
export const price = (x) => (fin(x) ? x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: x < 10 ? 4 : 2 }) : '—');
// Dates as people write them: 16 Nov 2021. Text from the checker carries 2021-11-16, which plainDays puts right.
export const longDay = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(`${d}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : String(d ?? ''));
export const plainDays = (text) => String(text ?? '').replace(/\b\d{4}-\d\d-\d\d\b/g, longDay);
/** The checker's commonest refusals, said as what was found and what to do about it. Any other is passed on as it is. */
export function plainProblem(text) {
  let m = String(text).match(/^Row (\d+): "(.*)" is not a date/);
  if (m) return m[1] === '2' ? [`The first column should hold dates, but it starts with “${m[2]}”.`, 'Put the date of each result first, with its year: 2024-01-31, for example.'] : [`Row ${m[1]} has “${m[2]}” where its date should be.`, 'Correct that row or remove it, then check the file again.'];
  m = String(text).match(/^(\d{4}-\d\d-\d\d) has more than one row\. Give each day/);
  if (m) return [`${longDay(m[1])} has more than one row.`, 'Keep one row for each date, in order. If each row is a trade, name its columns “Close time” and “Profit”, and the trades of a day are added up.'];
  m = String(text).match(/^(These returns are .* apart, which is too far to check\.) (.*)$/);
  if (m) return [m[1], m[2]];
  m = String(text).match(/^On (\d{4}-\d\d-\d\d), "(.*)" says "(.*)", which is not a number\.$/);
  if (m) return [`On ${longDay(m[1])}, “${m[2]}” says “${m[3]}”, which is not a number.`, 'Write that day’s own figure there. Put 0 only if nothing changed.'];
  m = String(text).match(/^"(.*)" is (.+) on (\d{4}-\d\d-\d\d)\. (A return can't be worked out from a balance of zero or less\.)$/);
  if (m) return [`“${m[1]}” is ${m[2]} on ${longDay(m[3])}. ${m[4]}`, 'If it is a running profit, add the account’s starting balance to every row. Or export daily returns instead.'];
  m = String(text).match(/^(Some cells of ".*" have a percent sign and some don't: .*)$/);
  if (m) return [plainDays(m[1]).replace(/"([^"]*)"/g, '“$1”'), 'Write them all the same way: 1.5% in every row, or 0.015 in every row.'];
  m = String(text).match(/^Only a benchmark column was found \("(.*)"\)/);
  if (m) return [`The only results here are in “${m[1]}”, which is read as the market to compare with.`, 'Add your strategy’s returns in a column beside it. If these are your own results, name the column “return”.'];
  return [plainDays(text)];
}
export const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Phones and tablets can't hover, so there the hints say "tap" and "slide" instead of "hover" and "click".
export const touchFirst = () => !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

// A chart that reads out the values under the pointer: `show(clientX)` reads, `clear()` puts it back at rest. A mouse
// or pen reads as it moves and clears when it leaves. A finger reads on a tap or a sideways slide (verify.css gives
// [data-scrub] `touch-action: pan-y pinch-zoom`, so a slide isn't taken for a scroll), and the reading stays once it
// lifts, so charts that follow each other can be scrolled to at the same date. A swipe up or down still scrolls: the
// browser cancels the touch, and the reading kept before it comes back. A tap outside every chart clears it.
let kept = null;
export function scrub(el, show, clear) {
  el.dataset.scrub = '';
  const touch = (e) => e.pointerType === 'touch';
  el.addEventListener('pointermove', (e) => show(e.clientX));
  el.addEventListener('pointerleave', (e) => { if (!touch(e)) clear(); });
  el.addEventListener('pointerup', (e) => {
    if (!touch(e)) return;
    if (kept && kept.el !== el && kept.el.isConnected) kept.clear();
    const x = e.clientX; show(x); kept = { el, clear, show: () => show(x) };
  });
  el.addEventListener('pointercancel', (e) => { if (!touch(e)) return; clear(); if (kept?.el.isConnected) kept.show(); else kept = null; });
  if (!scrub.wired) {
    scrub.wired = true;
    document.addEventListener('pointerup', (e) => { if (kept && touch(e) && !e.target.closest?.('[data-scrub]')) { const k = kept; kept = null; if (k.el.isConnected) k.clear(); } }, true);
  }
}

/** GET JSON from this site. Returns null on any failure (callers show an unavailable state). */
export async function getJSON(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch { return null; }
}

const cache = new Map();
/** The published research records (each fetched once per page). */
export function records() {
  if (!cache.has('rec')) cache.set('rec', Promise.all([getJSON('/research/holdouts.json'), getJSON('/research/paper.json'), getJSON('/research/zoo.json'), getJSON('/research/universe.json'), getJSON('/research/universe-crosscheck.json'), getJSON('/research/shortcuts.json'), getJSON('/research/challengers.json'), getJSON('/research/quantum.json')])
    .then(([holdouts, paper, zoo, universe, crossUniverse, shortcuts, challengers, quantum]) => {
      const runs = holdouts?.runs || [];
      const pick = (t) => runs.filter((r) => r.type === t && !r.forced).at(-1) || null;
      return { holdouts, paper, zoo, universe, crossUniverse, shortcuts, challengers, quantum, portfolio: pick('portfolio'), backcast: pick('backcast'), crosscheck: pick('crosscheck') };
    }));
  return cache.get('rec');
}

/** Market data status from this server: { connected, provider } or { connected: false, reason }. */
export function marketStatus() {
  if (!cache.has('ms')) cache.set('ms', getJSON('/api/market?fn=status').then((s) => s || { connected: false, reason: 'No market-data service on this server.' }));
  return cache.get('ms');
}

/** Daily bars from the server's provider. Returns { bars, demo, provenance } or null. Never invents data. */
export async function bars(symbol, range = '5Y', adj = 'all') {
  const key = `b:${symbol}:${range}:${adj}`;
  if (!cache.has(key)) cache.set(key, getJSON(`/api/market?fn=bars&symbol=${encodeURIComponent(symbol)}&range=${range}&adj=${adj}`));
  return cache.get(key);
}

export function toast(msg) {
  let t = document.getElementById('vtoast');
  if (!t) { t = document.createElement('div'); t.id = 'vtoast'; t.className = 'vtoast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200);
}

export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Read a CSS custom property (for canvas drawing in the same colours as the CSS). */
export function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** Make a table sortable by clicking headers with data-sort="key"; rows supply values via getter(row, key). */
export function sortable(table, rows, getter, render) {
  let key = null, dir = 1;
  table.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]'); if (!th) return;
    const k = th.dataset.sort; dir = key === k ? -dir : (th.classList.contains('n') ? -1 : 1); key = k;
    rows.sort((a, b) => { const x = getter(a, k), y = getter(b, k); return (x == null) - (y == null) || (x < y ? -dir : x > y ? dir : 0); });
    table.querySelectorAll('th[data-sort]').forEach((h) => h.setAttribute('aria-sort', h === th ? (dir > 0 ? 'ascending' : 'descending') : 'none'));
    render();
  });
  table.querySelectorAll('th[data-sort]').forEach((h) => { h.tabIndex = 0; h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.click(); } }); });
}
