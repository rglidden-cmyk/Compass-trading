// Shared renderers for research records: performance tables, horizontal bar charts, status badges, line charts.
import { esc, num, pct, fin } from './fmt.js';
import { STRATEGIES, byId, statusOf, ROLE_LABEL } from './catalog.js';
import { missedSessions } from '../calendar.js';

const longDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * A notice when the forward paper record is missing closed trading days (weekends and market holidays never count,
 * and each day's booking has five hours after the close to run), or '' when it is up to date. Says what happens to
 * the gap, so a stalled record is never mistaken for a live one.
 */
export function paperLagNotice(paper, now = new Date()) {
  const last = paper?.entries?.at(-1)?.date, miss = missedSessions(last, now), n = miss.length;
  if (!n) return '';
  return `<div class="notice warn" role="status"><p><b>The record is behind.</b> Its last booked day is ${esc(longDate(last))}, and ${n} trading day${n === 1 ? ' since then has' : 's since then have'} not been booked yet. When booking resumes, the whole gap is booked as one step at the weights set on ${esc(longDate(last))}, so nothing is filled in with hindsight.</p></div>`;
}

/**
 * A long part that folds away on a phone (verify.css): what is marked data-f="name" waits behind this button. It is
 * still in the page, shows on wider screens and prints. wireFolds() makes the buttons work for everything in `root`.
 */
export const foldBtn = (name, more, less) => `<button type="button" class="btn sm ev-fold" data-fold="${name}" aria-expanded="false" data-more="${esc(more)}" data-less="${esc(less)}">${esc(more)}</button>`;
export function wireFolds(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('.ev-fold'); if (!b) return;
    const box = b.closest('section, [data-fbox]'), open = b.getAttribute('aria-expanded') !== 'true';
    box.querySelectorAll(`[data-f="${b.dataset.fold}"]`).forEach((el) => el.classList.toggle('shown', open));
    box.querySelectorAll(`[data-fold="${b.dataset.fold}"]`).forEach((x) => { x.setAttribute('aria-expanded', String(open)); x.textContent = open ? x.dataset.less : x.dataset.more; });
  });
}

export function badge(st) {
  return `<span class="badge ${st.tone}" data-tip="${esc(st.why)}" tabindex="0">${esc(st.label)}</span>`;
}

/**
 * Table markup with its parts named for screen readers. On a narrow card a `.fit` table is laid out on two lines a row
 * (verify.css), and a table that is no longer displayed as one loses its rows and headings unless each part says what it is.
 */
const PART = { table: 'table', thead: 'rowgroup', tbody: 'rowgroup', tfoot: 'rowgroup', tr: 'row', td: 'cell', th: 'columnheader' };
export const tableRoles = (html) => html.replace(/<(table|thead|tbody|tfoot|tr|td|th)(?=[\s>])/g, (m, t) => `${m} role="${PART[t]}"`);

/** rows: [label, {sharpe,cagr,vol,maxDD}, highlight?] */
export function perfTable(rows, { first = 'Portfolio', vol = true } = {}) {
  return tableRoles(`<div class="fit-b"><table class="cardtable fit" aria-label="${esc(first)}: results"><thead><tr><th scope="col">${esc(first)}</th><th class="n" scope="col">Sharpe</th><th class="n" scope="col">Return / yr</th>${vol ? '<th class="n" scope="col">Volatility</th>' : ''}<th class="n" scope="col">Worst drawdown</th></tr></thead><tbody>
  ${rows.filter((r) => r[1]).map(([n, m, me]) => `<tr${me ? ' class="me"' : ''}><td>${esc(n)}</td><td class="n">${num(m.sharpe)}</td><td class="n">${pct(m.cagr)}</td>${vol ? `<td class="n">${pct(m.vol)}</td>` : ''}<td class="n">−${pct(m.maxDD)}</td></tr>`).join('')}
  </tbody></table></div>`);
}

/**
 * data-anim for a chart drawn again in place of `prev` (a resize, a phone layout): one that has already played, or
 * begun to, is redrawn still; one still waiting for its entrance keeps waiting. See chartEntrances() in shell.js.
 */
export const animAttr = (prev) => `data-anim="${prev?.dataset.anim ? 'done' : ''}"`;

/** Horizontal bars. items: [{ id, label, value, tone, note }]; refLine: { value, label }. */
export function hbars(items, { max, min = 0, refLine, fmt = (v) => num(v), interactive = false, ariaLabel = 'Bar chart' } = {}) {
  const hi = max ?? Math.max(...items.map((i) => i.value), refLine?.value ?? 0) * 1.08;
  const lo = Math.min(min, ...items.map((i) => i.value));
  const x = (v) => ((v - lo) / (hi - lo || 1)) * 100;
  const ref = refLine ? `<i style="left:calc(${x(refLine.value).toFixed(2)}% - 1px);width:0;border-left:2px dashed var(--muted);background:none" title="${esc(refLine.label)}"></i>` : '';
  const row = (it, i) => {
    const inner = `<span class="lbl">${esc(it.label)}</span><span class="track" aria-hidden="true"><i class="ch-bar${it.value < 0 ? ' ch-r' : ''}" style="left:${x(Math.min(0, it.value)).toFixed(2)}%;width:${Math.abs(x(it.value) - x(0)).toFixed(2)}%;background:${it.color || (it.tone === 'hl' ? 'var(--blue)' : it.tone === 'pos' ? 'var(--pos)' : it.tone === 'neg' ? 'var(--neg)' : 'var(--line2)')}"></i>${ref}</span><span class="v">${fmt(it.value)}</span>`;
    return interactive ? `<button type="button" class="hb btnrow" data-id="${esc(it.id)}" aria-pressed="false" style="--i:${i}">${inner}</button>` : `<div class="hb" style="--i:${i}">${inner}</div>`;
  };
  return `<div class="hbars" role="${interactive ? 'group' : 'img'}" aria-label="${esc(ariaLabel)}" data-anim>${items.map(row).join('')}</div>`;
}

/** Simple SVG line chart. series: [{ values, color, dash, label }], x labels optional. */
export function lineSvg(series, { w = 600, h = 160, zero = null, ariaLabel = 'Line chart', fmtY = (v) => num(v) } = {}) {
  const all = series.flatMap((s) => s.values.filter(fin));
  if (!all.length) return '';
  let lo = Math.min(...all), hi = Math.max(...all); if (zero != null) { lo = Math.min(lo, zero); hi = Math.max(hi, zero); }
  const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const n = Math.max(...series.map((s) => s.values.length));
  const X = (i) => 44 + (i / Math.max(1, n - 1)) * (w - 52), Y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (h - 24);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const path = (vals) => vals.map((v, i) => (fin(v) ? `${X(i).toFixed(1)},${Y(v).toFixed(1)}` : null)).filter(Boolean).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(ariaLabel)}" style="width:100%;height:auto;display:block" data-anim>
    ${ticks.map((t) => `<line x1="44" x2="${w - 8}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--grid)"/><text x="40" y="${Y(t) + 4}" text-anchor="end" font-size="10" fill="var(--muted)" font-family="var(--mono)">${esc(fmtY(t))}</text>`).join('')}
    ${zero != null ? `<line x1="44" x2="${w - 8}" y1="${Y(zero)}" y2="${Y(zero)}" stroke="var(--line2)" stroke-dasharray="3 3"/>` : ''}
    ${series.map((s) => `<polyline class="ch-line" fill="none" stroke="${s.color || 'var(--blue)'}" stroke-width="${s.width || 1.6}" ${s.dash ? 'stroke-dasharray="4 3"' : ''} points="${path(s.values)}" vector-effect="non-scaling-stroke"/>`).join('')}
  </svg>`;
}

/** The lab preview / strategy table rows from the catalog, the cross-market record and the paper record. */
export function strategyRows(rec) {
  const cc = rec.crosscheck?.results || {};
  return STRATEGIES.map((s) => ({ s, st: statusOf(s, { paper: rec.paper }), cc: cc[s.id] || null }));
}

export function labTable(rec, { link = true } = {}) {
  const rows = strategyRows(rec).filter((r) => r.s.role !== 'benchmark');
  return `<table class="cardtable"><thead><tr><th scope="col">Strategy</th><th scope="col">Role</th><th scope="col">What it changes</th><th class="n" scope="col">Cross-market Sharpe</th><th class="n" scope="col">After ${rec.crosscheck?.tries ?? 'all'} tries</th><th scope="col">Status</th></tr></thead><tbody>
  ${rows.map(({ s, st, cc }) => `<tr${s.role === 'champion' ? ' class="me"' : ''}><td>${link ? `<a href="/lab.html#${s.id}">${esc(s.name)}</a>` : esc(s.name)}</td><td><span class="badge ${s.role === 'champion' ? 'solid' : ''}">${ROLE_LABEL[s.role]}</span></td><td class="muted">${esc(s.short)}</td><td class="n">${cc ? num(cc.sharpe) : '—'}</td><td class="n">${cc ? num(cc.haircutSharpe) : '—'}</td><td>${badge(st)}</td></tr>`).join('')}
  </tbody></table>`;
}

export { byId };
