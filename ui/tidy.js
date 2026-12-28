// Turns pasted cells or a file's text into the plain table the checker reads: ISO dates (oldest first), a header row and
// decimal points. It only changes how a value is written, never what it says, and lists every change in `notes`, which
// the page shows. Where the text can't settle the meaning, it says what is missing instead of guessing.
import { ORDERS, columnKind, columnRole, daySeconds, helperColumns, marketColumn, isOrderList, isTradeLog, monthEnd, readAmount, repeats } from '../validate.js';
import { leanResult } from '../lean.js';
import { splitBatchCsv, strategyColumn } from '../verify.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);

function split(line, delim) {
  if (delim === ' ') return line.trim().split(/\s+/);
  const out = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur);
  return out.map((x) => x.trim());
}
const NUMERIC_DATE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d\d)(?=$|[\sT])/, NAMED_DATE = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*\.?,?[\s-](\d{4}|\d\d)(?=$|[\sT,])/i;
const fullYear = (y) => (y.length > 2 ? y : String(+y < 70 ? 2000 + +y : 1900 + +y));
const WEEKDAY = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+(?=[a-z\d])/i;
/** Seconds since 1970, also in thousandths, millionths or billionths (TradingView and pandas write these): the time as text, or null. */
function unixTime(c) {
  const t = String(c).trim().replace(/\.0+$/, ''), per = { 10: 1, 13: 1e3, 16: 1e6, 19: 1e9 }[/^[1-9]\d+$/.test(t) ? t.length : 0];
  return per ? new Date(Math.floor(Number(t) / per + 1e-4) * 1000).toISOString().slice(0, 19).replace('T', ' ') : null;
}
/**
 * Excel's own day numbers: 41641 is 2 January 2014, 41641.5 noon that day. A date column that lost its date format is saved like this. Gives the
 * dates as text, or null. Only for a column named as a date and whole years from 1970 to 2069, since a price can look the same.
 */
function excelDays(name, cells) {
  const n = cells.map((c) => String(c).trim()), filled = n.filter(Boolean);
  if (!/^$|date|time|day|datum|data|fecha|jour/i.test(String(name).trim()) || filled.length < 2 || !filled.every((c) => /^\d{5}(\.\d+)?$/.test(c) && +c >= 25569 && +c < 62093)) return null;
  return n.map((c) => { if (!c) return c; const t = new Date(Math.round((+c - 25569) * 86400) * 1000).toISOString(); return c.includes('.') ? t.slice(0, 19).replace('T', ' ') : t.slice(0, 10); });
}
const turns = (list, k) => list.filter((m, i) => i && m[k] !== list[i - 1][k]).length;
/** How a column writes its dates: whether 03/04 is 3 April is decided by the whole column, not cell by cell. */
function dateReader(raw, likelyDayFirst = false) {
  const bare = (c) => c.replace(WEEKDAY, ''), cells = raw.map(bare);
  // 24-01-02 can put the year first or last. It is read only when the column settles it: the year is the part that changes least.
  const all = cells.map((c) => c.match(NUMERIC_DATE)).filter(Boolean), short = all.some((m) => m[4].length < 4), last = turns(all, 4), known = !short || (last < turns(all, 1) && last < turns(all, 3));
  const parts = known ? all : [], named = cells.map((c) => c.match(NAMED_DATE)).filter((m) => m?.[3].length === 2), namedOk = turns(named, 3) <= turns(named, 1);
  // With no day above 12 to go by: dots mean day first (as in Germany); slashes and dashes are read month first.
  const dayFirst = parts.some((m) => +m[1] > 12) || (!parts.some((m) => +m[3] > 12) && parts.length > 0 && (likelyDayFirst || parts.every((m) => m[2] === '.')));
  const unsure = parts.length > 0 && !parts.some((m) => +m[1] > 12 || +m[3] > 12);
  const read = (cell) => {
    const c = bare(cell); let m = c.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return iso(m[1], +m[2], +m[3]);
    m = c.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return iso(m[1], +m[2], +m[3]);
    m = known && c.match(NUMERIC_DATE); if (m) return dayFirst ? iso(fullYear(m[4]), +m[3], +m[1]) : iso(fullYear(m[4]), +m[1], +m[3]);
    m = c.match(NAMED_DATE); if (m && (namedOk || m[3].length > 2)) return iso(fullYear(m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    m = c.match(/^([a-z]{3})[a-z]*\.?\s(\d{1,2}),?\s(\d{4})/i); if (m) return iso(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    return unixTime(c)?.slice(0, 10) ?? null;
  };
  return { read, dayFirst, unsure, numeric: parts.length > 0, short: (short && known) || named.length > 0 };
}
const longDate = (d) => (d ? new Date(`${d}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'no date');
const BLANK = /^(|-|n\/?a|#n\/a|nan|null|none)$/i;
/** Read a column of numbers: "1.234,5", "$1,234.50", "(0.4)", "−0.5 %". Returns plain numbers as text. */
function numberReader(cells) {
  const bare = cells.map((c) => c.replace(/[$€£%\s\u00a0\u202f]/g, '').replace(/[−–]/g, '-').replace(/^\((.*)\)$/, '-$1'));
  const filled = cells.filter((c) => !BLANK.test(c.trim())).length; // a strategy that starts late leaves its first cells blank
  const pct = cells.filter((c) => /%$/.test(c)).length > filled / 2;
  // A comma is a decimal comma when some cell can't be read with it as a thousands mark (0,5 or 1.234,5).
  const decimal = bare.some((c) => /^-?[\d.]*,\d+$/.test(c) && !/^-?[1-9]\d{0,2}(,\d{3})+$/.test(c)) || (pct && bare.some((c) => c.includes(',')) && !bare.some((c) => c.includes('.')));
  const plain = bare.map((c) => (decimal ? c.replace(/\./g, '').replace(',', '.') : c.replace(/,(?=\d{3}(\D|$))/g, '')));
  return { plain, pct, decimal, isNumber: filled > 0 && plain.filter((c) => c !== '' && Number.isFinite(Number(c))).length >= filled / 2 };
}

/** The text as rows of cells. */
function table(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (!lines.length) return [];
  const has = (d) => lines[0].includes(d), delim = has('\t') ? '\t' : has(';') ? ';' : has(',') && !/^\d{1,2}[./]\d{1,2}[./]\d{4}\s+-?\d+,\d+\s*%?$/.test(lines[0]) ? ',' : ' ';
  return unnumbered(lines.map((l) => split(l, delim)));
}
/** Without the column of row numbers that pandas writes first (its name is empty), when the dates stand right after it. */
function unnumbered(rows) {
  const [head = [], ...body] = rows; if (head.length < 3 || body.length < 2 || !/^(|index|unnamed: 0)$/i.test(head[0] ?? '')) return rows;
  if (!body.every((r, i) => /^\d+$/.test(r[0] ?? '') && (!i || +r[0] === +body[i - 1][0] + 1))) return rows;
  const { read } = dateReader(body.map((r) => r[1] ?? '')); return body.every((r) => read(r[1] ?? '') || monthEnd(r[1] ?? '')) || excelDays(head[1], body.map((r) => r[1] ?? '')) ? rows.map((r) => r.slice(1)) : rows;
}
// ---------- lists of trades from trading platforms ----------
const money = (c) => readAmount(c).value;
const WORTH = String.raw`(?:net\s+)?(?:p\s*&\s*l|pnl|profit)`, CCY = String.raw`(?:\s+\(?[a-z]{3,5}\)?)?`;
const PNL = new RegExp(`^${WORTH}${CCY}$`, 'i'), CUM = new RegExp(`^cum(?:\\.|ulative)?\\s+${WORTH}${CCY}$`, 'i'), CUM_PCT = new RegExp(`^cum(?:\\.|ulative)?\\s+${WORTH}\\s*%$`, 'i');
const n0 = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const asTrades = (closed) => ['Close time,Profit', ...closed.map(([d, p]) => `${d},${Number(p.toFixed(6))}`)].join('\n');

/**
 * TradingView's "List of trades": two rows for each trade, its entry and its exit, both with the trade's profit. Only exits
 * are counted, on their own date. Cumulative profit is given in money and as a percent of the starting balance, so the
 * balance can be worked out; it is used only when several rows agree on it.
 */
function tradingView(rows) {
  const at = rows.slice(0, 50).findIndex((r) => r.some((c) => /^trade\s*(#|no\.?|number)$/i.test(c)) && r.some((c) => /^type$/i.test(c)) && r.some((c) => PNL.test(c)));
  if (at < 0) return null;
  const h = rows[at], col = (re) => h.findIndex((c) => re.test(c)), type = col(/^type$/i), when = col(/^(date|time)\b/i), pnl = col(PNL), sig = col(/^signal$/i), cum = col(CUM), cumPct = col(CUM_PCT);
  if (when < 0) return null;
  const all = rows.slice(at + 1).filter((r) => /^exit\b/i.test(r[type] ?? '')), done = all.filter((r) => !/^open$/i.test(r[sig] ?? '') && BLANK.test(r[when] ?? '') === false);
  const d = dateReader(done.map((r) => r[when])), closed = [], notes = []; let bad = null;
  for (const r of done) { const day = d.read(r[when]), p = money(r[pnl]); if (day && Number.isFinite(p)) closed.push([day, p]); else bad ??= r; }
  if (bad) return { error: { what: `Trade ${bad[col(/^trade\s*(#|no\.?|number)$/i)]} has a date or a profit that can’t be read (“${bad[when]}”, “${bad[pnl]}”).`, how: 'Export the list of trades again with the platform set to English, or fix that row.' } };
  if (closed.length < 2) return { error: { what: 'This is a TradingView list of trades with fewer than two closed trades.', how: 'Test a longer period, then export it again.' } };
  notes.push(`Read as TradingView’s list of trades: ${n0(closed.length)} closed trades, each counted once, on the day it closed, from “${h[pnl]}”.`);
  if (all.length > done.length) notes.push(`${all.length - done.length} trade${all.length - done.length === 1 ? ' was' : 's were'} still open and left out.`);
  if (d.numeric && d.dayFirst) notes.push('Dates were read with the day first.');
  else if (d.unsure) notes.push('Dates like 03/04 were read with the month first.');
  let account = null;
  if (cum >= 0 && cumPct >= 0) {
    // The percent is rounded, so the rows with the largest ones are the most exact.
    const est = done.map((r) => [money(r[cum]), money(String(r[cumPct]).replace('%', ''))]).filter(([m, p]) => Number.isFinite(m) && Math.abs(p) >= 1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 9).map(([m, p]) => m / (p / 100));
    const best = est[0], round = Number(best?.toPrecision(2));
    if (est.length >= 3 && best > 0 && est.every((x) => Math.abs(x / best - 1) < 0.01)) {
      account = Math.abs(round / best - 1) < 0.002 ? round : Math.round(best);
      notes.push(`The cumulative columns imply a starting balance of ${n0(account)}. An account size you enter is used instead.`);
    }
  }
  return { csv: asTrades(closed), notes, account };
}

/**
 * MetaTrader's "Deals" table: one row for each order filled. "in" opens a position and holds no profit, "out" closes one, and
 * a "balance" row is money paid in, which is not a profit. The first ones give the starting balance.
 */
function deals(rows) {
  const at = rows.findIndex((r) => r.some((c) => /^deal$/i.test(c)) && r.some((c) => /^direction$/i.test(c)) && r.some((c) => /^profit$/i.test(c)));
  if (at < 0) return null;
  const h = rows[at], col = (re) => h.findIndex((c) => re.test(c)), type = col(/^type$/i), dir = col(/^direction$/i), pnl = col(/^profit$/i), sym = col(/^symbol$/i), when = col(/^(time|date)$/i);
  const costs = h.map((c, j) => (/^(commission|fee|swap|taxes)$/i.test(c) ? j : -1)).filter((j) => j >= 0), closed = [], owed = new Map(); let paid = 0, later = 0;
  const body = rows.slice(at + 1), d = dateReader(body.map((r) => r[when] ?? ''));
  for (const r of body) {
    const day = d.read(r[when] ?? ''); if (!day) continue; // totals and the headings of the next table
    const kind = (r[type] ?? '').toLowerCase(), p = money(r[pnl]) || 0;
    if (/^(balance|credit|deposit|withdrawal)/.test(kind)) { if (closed.length) later++; else paid += p; continue; }
    if (!/^(buy|sell)$/.test(kind)) continue;
    const lost = [pnl, ...costs].find((j) => /\d/.test(r[j] ?? '') && !Number.isFinite(money(r[j])));
    if (lost !== undefined) return { error: { what: `A deal on ${day} has an amount that can’t be read (“${r[lost]}”).`, how: 'Save the report again, or fix that row.' } };
    const cost = costs.reduce((a, j) => a + (money(r[j]) || 0), 0), k = r[sym];
    if (/out/i.test(r[dir] ?? '')) { closed.push([day, p + cost + (owed.get(k) || 0)]); owed.delete(k); } else owed.set(k, (owed.get(k) || 0) + p + cost); // what opening cost is counted when it closes
  }
  if (closed.length < 2) return { error: { what: 'This MetaTrader report has fewer than two closed trades.', how: 'Test a longer period, or show the whole history, then save the report again.' } };
  const notes = [`Read as MetaTrader’s table of deals: ${n0(closed.length)} closing deals, with ${costs.length ? `${costs.map((j) => h[j].toLowerCase()).join(', ').replace(/, (?=[^,]*$)/, ' and ')} included` : 'no costs listed'}.`];
  if (paid > 0) notes.push(`The starting balance in the report is ${n0(paid)}. An account size you enter is used instead.`);
  if (later) notes.push(`${later} later payment${later === 1 ? '' : 's'} in or out of the account ${later === 1 ? 'is' : 'are'} not counted as profit.`);
  return { csv: asTrades(closed), notes, account: paid > 0 ? paid : null };
}
/**
 * Interactive Brokers' activity statement: many tables in one file, each row starting with its table's name. One row for
 * each order filled; one that only opens a position holds no realized profit and is not a closed trade. Its realized
 * profit is already after commission. Also read when only the trades table is given.
 */
function ibkr(rows) {
  const isHead = (r) => r.some((c) => /^date\/time$/i.test(c)) && r.some((c) => /^realized p\/l$/i.test(c)), at = rows.findIndex(isHead);
  if (at < 0) return null;
  const whole = /^trades$/i.test(rows[at][0]) && /^header$/i.test(rows[at][1] ?? ''), closed = [], found = [], currencies = new Set(); let h = null, skipped = 0;
  for (const r of rows.slice(at)) {
    if (whole ? /^trades$/i.test(r[0]) && /^header$/i.test(r[1] ?? '') : isHead(r)) { h = isHead(r) ? r : null; continue; }
    if (whole && !(/^trades$/i.test(r[0]) && /^data$/i.test(r[1] ?? '') && /^(order|trade)$/i.test(r[2] ?? ''))) continue; // totals and other tables
    if (h) found.push([h, r]); else skipped++;
  }
  const get = (hd, r, re) => r[hd.findIndex((c) => re.test(c))] ?? '';
  const d = dateReader(found.map(([hd, r]) => get(hd, r, /^date\/time$/i)));
  for (const [hd, r] of found) {
    const when = get(hd, r, /^date\/time$/i), pnl = get(hd, r, /^realized p\/l$/i), day = d.read(when), p = money(pnl), code = get(hd, r, /^code$/i).split(/[;\s]+/);
    if (!day && !whole) continue; // totals
    if (!day || !Number.isFinite(p)) { if (BLANK.test(pnl.trim())) continue; return { error: { what: `A trade has a date or a profit that can’t be read (“${when}”, “${pnl}”).`, how: 'Download the statement again as CSV, in English.' } }; }
    if (p === 0 && !code.includes('C')) continue;
    closed.push([day, p]); const cur = get(hd, r, /^currency$/i); if (cur) currencies.add(cur);
  }
  if (currencies.size > 1) return { error: { what: `These trades are in several currencies (${[...currencies].join(', ')}), so their profits can’t be added up.`, how: 'Keep the trades of one currency, then try again.' } };
  if (closed.length < 2) return { error: { what: 'This Interactive Brokers statement has fewer than two closed trades.', how: 'Choose a longer period, then download the statement again.' } };
  const notes = [`Read as Interactive Brokers’ list of trades: ${n0(closed.length)} closing orders, from “Realized P/L”, which is already after commission.`];
  if (skipped) notes.push(`${n0(skipped)} currency conversion${skipped === 1 ? ' has' : 's have'} no realized profit and ${skipped === 1 ? 'was' : 'were'} left out.`);
  if (d.numeric && d.dayFirst) notes.push('Dates were read with the day first.'); else if (d.unsure) notes.push('Dates like 03/04 were read with the month first.');
  return { csv: asTrades(closed), notes, account: null };
}

/** Tradovate's performance report: when each trade was bought and sold. The later of the two is when it closed. */
function tradovate(rows) {
  const h = rows[0] ?? [], col = (re) => h.findIndex((c) => re.test(c)), b = col(/^bought\s*timestamp$/i), s = col(/^sold\s*timestamp$/i), pnl = col(/^(pnl|p&l|p\/l)$/i);
  if (b < 0 || s < 0 || pnl < 0) return null;
  const body = rows.slice(1), d = dateReader(body.flatMap((r) => [r[b] ?? '', r[s] ?? ''])), closed = [];
  for (const r of body) {
    const days = [d.read(r[b] ?? ''), d.read(r[s] ?? '')], p = money(r[pnl]);
    if (!days[0] && !days[1] && BLANK.test((r[pnl] ?? '').trim())) continue;
    if (!days[0] || !days[1] || !Number.isFinite(p)) return { error: { what: `A trade has a date or a profit that can’t be read (“${r[b]}”, “${r[s]}”, “${r[pnl]}”).`, how: 'Export the performance report again as CSV.' } };
    closed.push([days[0] > days[1] ? days[0] : days[1], p]);
  }
  if (closed.length < 2) return { error: { what: 'This Tradovate report has fewer than two closed trades.', how: 'Choose a longer period, then export it again.' } };
  const notes = [`Read as Tradovate’s performance report: ${n0(closed.length)} closed trades, each on the day it closed. The report lists no fees, so none were taken off and the real result is lower.`];
  if (d.dayFirst) notes.push('Dates were read with the day first.'); else if (d.unsure) notes.push('Dates like 03/04 were read with the month first.');
  return { csv: asTrades(closed), notes, account: null };
}
const platformTrades = (rows) => tradingView(rows) || deals(rows) || ibkr(rows) || tradovate(rows);

/**
 * Rows from a workbook's sheets or a report saved as a web page: { text, notes, account }, { error }, or null when nothing in
 * them can be checked. A known list of trades wins; then any list of trades; then the longest run of dated rows.
 */
export function fromTables(tables) {
  for (const t of tables) { const p = platformTrades(t); if (p) return p.error ? p : { text: p.csv, notes: p.notes, account: p.account }; }
  const q = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c), csv = (rows) => rows.map((r) => r.map((c) => q(c ?? '')).join(',')).join('\n');
  for (const t of tables) {
    const at = t.findIndex((r) => r.length > 2 && isTradeLog(csv([r]))); if (at < 0) continue;
    const next = t.findIndex((r, i) => i > at + 1 && /^(orders|deals|open (trades|positions)|positions|working orders|summary|results)\b/i.test(r[0] ?? ''));
    return { text: csv(t.slice(at, next < 0 ? undefined : next)), notes: [], account: null };
  }
  let best = null;
  for (const sheet of tables) {
    const t = unnumbered(sheet);
    const first = Math.min(...t.map((r) => { const i = r.findIndex((c) => c !== ''); return i < 0 ? 99 : i; })), rows = t.map((r) => r.slice(first)), { read } = dateReader(rows.map((r) => r[0] ?? ''));
    const dated = rows.map((r) => !!read(r[0] ?? '') && r.slice(1).some((c) => c !== '')), from = dated.indexOf(true); if (from < 0) continue;
    let to = from; while (dated[to]) to++;
    if (to - from >= 2 && (!best || to - from > best.length - 1)) best = rows.slice(Math.max(0, from - 1), to);
  }
  if (!best) return null;
  const wide = Math.max(...best.map((r) => r.length));
  return { text: csv(best.map((r) => Array.from({ length: wide }, (_, j) => r[j] ?? ''))), notes: [], account: null };
}

const NOT_MADE = /\b(unreali[sz]ed|open|max(imum)?|min(imum)?|avg|average|mean|total|factor|target|margin|ratio|percent|pct)\b|%/;
/**
 * A strategy's own profit in money, with its name in the heading ("alpha pnl", "Gold cumulative P&L ($)"): the heading a list of
 * trades has for it, or null. Money is told from returns by size, as for a plain "pnl": half the days are above 5.
 */
function moneyHeading(name, cells) {
  const n = name.toLowerCase().replace(/[_\s-]+/g, ' ').trim(); if (!/(^|\s)(pnl|p ?[&/] ?l|profit)(\s|$)/.test(n) || NOT_MADE.test(n)) return null;
  const v = cells.filter((c) => c !== '' && c != null).map(Number).filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
  return v.length && v[v.length >> 1] > 5 ? (/\b(cum(ulative)?|running|accumulated)\b/.test(n) ? 'cumulative pnl' : 'pnl') : null;
}
/** Rewrite a table's dates (first column) and numbers. How each column is written is settled from the whole column. */
function clean(head, rows, percent, notes) {
  head = [...head];
  const unix = rows.length > 0 && rows.every((r) => unixTime(r[0])); if (unix) rows = rows.map((r) => [unixTime(r[0]), ...r.slice(1)]);
  const days = excelDays(head[0], rows.map((r) => r[0])); if (days) { notes.push(`Dates stored as Excel’s day numbers were read as in “${rows[0][0]}” = ${longDate(days[0].slice(0, 10))}.`); rows = rows.map((r, i) => [days[i], ...r.slice(1)]); }
  const d = dateReader(rows.map((r) => r[0])), dates = rows.map((r) => d.read(r[0]));
  if (d.numeric && d.dayFirst) notes.push('Dates were read with the day first.');
  else if (d.unsure) notes.push('Dates like 03/04 were read with the month first. If yours put the day first, write them as 2024-04-03.');
  else if (dates.some((x, i) => x && !/^\d/.test(rows[i][0]))) notes.push('Dates written with month names were read.');
  if (unix) notes.push('Dates written as seconds since 1970 were read as days in UTC.');
  if (d.short) notes.push(`Years with two digits were read as in “${rows[0][0]}” = ${longDate(dates[0])}.`);
  // Several rows a day keep their time, which says that they are hours of one record and in which order they came.
  const clock = /^time$/i.test(head[1] ?? '') ? 1 : 0, hours = dates.some((x, i) => i && x && x === dates[i - 1]) ? rows.map((r) => daySeconds(r[clock] ?? '')) : [];
  const timed = hours.length > 0 && hours.every(Number.isFinite) && dates.every(Boolean), hms = (s) => new Date(s * 1000).toISOString().slice(11, 19);
  const body = rows.map((r, i) => [timed ? `${dates[i]} ${hms(hours[i])}` : dates[i] || r[0], ...r.slice(1)]);
  for (let j = 1; j < head.length; j++) {
    const c = numberReader(body.map((r) => r[j] ?? '')); if (!c.isNumber) continue;
    const named = /%|pct|percent/i.test(head[j]);
    if (c.decimal) notes.push(`“${head[j]}” uses decimal commas.`);
    if (c.pct && !named) notes.push(`“${head[j]}” was read as percents.`);
    if ((c.pct || percent) && !named) head[j] += ' %';
    body.forEach((r, i) => { r[j] = c.plain[i]; });
  }
  return { head, body };
}
const inMoney = (names, more) => `${names.map((n) => `“${n}”`).join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${names.length === 1 ? 'holds' : 'hold'} profit in money, so the account size matters.${more ? ' Other columns are not used beside it.' : ''}`;
/** One strategy's rows as CSV, oldest first. */
function toCsv(head, body, notes) {
  const day = (r) => (/^\d{4}-\d\d-\d\d( \d\d:\d\d:\d\d)?$/.test(r[0]) ? r[0] : null);
  if (body.length > 1 && body.every((r, i) => day(r) && (!i || day(r) < day(body[i - 1])))) { body.reverse(); notes.push('The newest row came first, so the order was turned around.'); }
  return [head, ...body].map((r) => r.map((c) => c.replace(/[,\n]/g, ' ')).join(',')).join('\n');
}
/**
 * Many strategies in one table, named by a strategy_id column: { items: [{ id, csv }], notes }, or null when the text holds
 * one strategy. The table is cleaned before it is split, so every strategy's dates are read the same way.
 */
export function tidyMany(text) {
  if (platformTrades(table(text)) || isOrderList(table(text)[0] ?? [])) return null;
  if (isTradeLog(text)) { const t = tidy(text), items = splitBatchCsv(t.csv); return items.length ? { items, notes: t.notes } : null; }
  const [first = [], ...rows] = table(text), k = rows.length ? strategyColumn(first, rows) : -1;
  if (k < 0) return null;
  const rest = (r) => r.filter((_, j) => j !== k), notes = [], groups = new Map();
  const { head, body } = clean(rest(first), rows.map(rest), false, notes);
  body.forEach((r, i) => { const id = (rows[i][k] || '').trim(); if (id) groups.has(id) ? groups.get(id).push(r) : groups.set(id, [r]); });
  return { items: [...groups].map(([id, b]) => ({ id, csv: toCsv(head, b, notes) })), notes: [...new Set(notes)] };
}

/**
 * Were these returns written in percent, with nothing in the file to say so? Half of all daily moves being over 5% (or
 * weekly and monthly ones over 30%) is not how real accounts move. Gives the same table with those columns marked as
 * percents, for the page to offer: { csv, names, typical }. Null when the figures read normally. Never applied unasked.
 */
export function asPercents(csv, daily = true) {
  const [head, ...body] = table(csv); if (!head || !body.length) return null;
  const names = [], aside = helperColumns(head.slice(1)); let typical = 0;
  const marked = head.map((name, j) => {
    if (!j || aside.has(j - 1) || columnRole(name) === 'factor') return name;
    const v = body.map((r) => (r[j] === '' || r[j] == null ? NaN : Number(r[j]))).filter(Number.isFinite);
    const size = v.filter((x) => x !== 0).map(Math.abs).sort((a, b) => a - b), mid = size[size.length >> 1] ?? 0;
    if (columnKind(name, v) !== 'returns' || mid <= (daily ? 0.05 : 0.3)) return name;
    names.push(name); typical ||= mid; return `${name} %`;
  });
  if (!names.length) return null;
  const quote = (c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return { csv: [marked, ...body].map((r) => r.map((c) => quote(String(c ?? ''))).join(',')).join('\n'), names, typical };
}

/** { csv, notes, account? } when the text can be read, or { error: { what, how } }. `percent` says that 0.5 means 0.5%. */
export function tidy(text, { percent = false } = {}) {
  if (/^\s*\{/.test(text)) return leanResult(text);
  let rows = table(text);
  if (!rows.length) return { error: { what: 'There is nothing to read yet.', how: 'Copy a date column and a returns column, then paste them.' } };
  const known = platformTrades(rows); if (known) return known;
  if (isOrderList(rows[0])) return { error: ORDERS };
  const notes = [], q = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  // A trade log keeps its rows and columns. Only its dates are rewritten, where they put the day first.
  if (isTradeLog(text)) {
    const [head, ...body] = rows, commas = [], named = [], unix = [], excel = []; let turned = false, rewritten = false;
    if (['Entry Time', 'Exit Time', 'Symbols', 'Order Ids'].every((n) => head.includes(n))) notes.push('Read as QuantConnect’s closed trades. “Download Results” on its Overview tab gives a better check: it includes open positions, the benchmark and the real balance.');
    // A file saved with decimal commas ("95,90 $") comes from a place that also writes the day first.
    if (!text.split(/\r?\n/, 1)[0].includes(',')) head.forEach((name, j) => {
      const c = numberReader(body.map((r) => r[j] ?? '')); if (!c.isNumber || !c.decimal) return;
      body.forEach((r, i) => { if (j < r.length) r[j] = c.plain[i]; }); commas.push(`“${name}”`);
    });
    if (commas.length) notes.push(`${commas.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${commas.length === 1 ? 'uses' : 'use'} decimal commas.`);
    head.forEach((_, j) => {
      const cells = body.map((r) => r[j] ?? ''), d = dateReader(cells, commas.length > 0), days = /date|time/i.test(head[j]) && excelDays(head[j], cells);
      if (days) { body.forEach((r, i) => { if (j < r.length) r[j] = days[i]; }); excel.push(`“${head[j]}”`); rewritten = true; return; }
      // Month names, weekdays and seconds since 1970, in a column named as a time: a long number elsewhere is an order's id.
      const filled = cells.filter((c) => c.trim()), plain = (c) => /^\d{4}[-/.]?\d{1,2}[-/.]?\d{1,2}(?!\d)/.test(c), odd = /date|time|close|exit|entry|open/i.test(head[j]) && !d.numeric && !filled.every(plain) && filled.filter(d.read).length >= 0.5 * filled.length;
      if (odd) {
        (filled.some(unixTime) ? unix : named).push(`“${head[j]}”`); body.forEach((r) => { const c = r[j] ?? '', to = d.read(c), s = daySeconds(c); if (to) r[j] = unixTime(c) ?? (s > 0 ? `${to} ${new Date(s * 1000).toISOString().slice(11, 19)}` : to); });
        rewritten = true; return;
      }
      if (!d.numeric || !(d.dayFirst || d.short)) return;
      body.forEach((r) => { const to = d.read(r[j] ?? ''); if (to) r[j] = r[j].replace(NUMERIC_DATE, to); }); if (d.dayFirst) turned = true; else rewritten = true;
    });
    if (turned) notes.push('Dates were read with the day first.');
    if (named.length) notes.push(`Dates written with month names were read, in ${named.join(' and ')}.`);
    if (excel.length) notes.push(`Dates stored as Excel’s day numbers were read, in ${excel.join(' and ')}.`);
    if (unix.length) notes.push(`Times written as seconds since 1970 were read in UTC, in ${unix.join(' and ')}.`);
    return turned || rewritten || commas.length ? { csv: [head, ...body].map((r) => r.map(q).join(',')).join('\n'), notes } : { csv: text, notes };
  }
  if (rows.every((r) => r.length < 2)) return { error: { what: 'Only one column was found.', how: 'Copy the date column together with the returns: the checks need to know when each return happened.' } };
  const first = dateReader(rows.map((r) => r[0]));
  if (first.read(rows[0][0]) || monthEnd(rows[0][0]) || excelDays('', rows.map((r) => r[0]))) {
    if (rows[0].length > 2) return { error: { what: `There are ${rows[0].length} columns and no names.`, how: 'Copy the row of column names too, so that the strategy, its benchmark and other versions are not mixed up.' } };
    rows = [['date', 'strategy'], ...rows]; notes.push('There was no row of column names, so the first column was read as the date and the second as the strategy.');
  }
  const { head, body } = clean(rows[0], rows.slice(1), percent, notes), aside = helperColumns(head.slice(1));
  // One strategy's profit in money, headed with its name, and nothing else to judge.
  const made = head.map((n, j) => (j && !aside.has(j - 1) && !['benchmark', 'factor'].includes(columnRole(n)) && numberReader(body.map((r) => r[j] ?? '')).isNumber ? j : 0)).filter(Boolean);
  const k = made[0], money = made.length === 1 && moneyHeading(rows[0][k], body.map((r) => r[k]));
  if (money) { notes.push(inMoney([rows[0][k]], head.length > 2)); return { csv: toCsv([head[0], money], body.map((r) => [r[0], r[k] ?? '']), notes), notes }; }
  return { csv: toCsv(head, body, notes), notes };
}

const VERSION = /^((v|ver|version|variant|var|param|params|run|trial|config|setting|set)[\s_-]*\d*|-?[\d.]+)$/i;
/**
 * A table with several return columns: { items: [{ id, csv }], names, versions, notes }, or null when it has fewer than two.
 * Each column becomes a strategy of its own, with the benchmark and factor columns beside it. `versions` says that the names
 * look like versions of one strategy instead (date,strategy,v1,v2); the page lets the person choose, since the text can't tell.
 */
export function tidyColumns(text) {
  if (isTradeLog(text) || platformTrades(table(text)) || isOrderList(table(text)[0] ?? [])) return null;
  const [first = [], ...rows] = table(text);
  if (rows.length < 2 || first.length < 3 || dateReader([first[0]]).read(first[0]) || excelDays('', [first, ...rows].map((r) => r[0])) || strategyColumn(first, rows) >= 0) return null;
  const notes = [], { head, body } = clean(first, rows, false, notes);
  let bench = -1; const shared = [], own = [], aside = helperColumns(head.slice(1));
  const market = head.slice(1).some((n) => columnRole(n) === 'benchmark') ? -1 : marketColumn(head.slice(1)) + 1 || -1;
  for (let j = 1; j < head.length; j++) {
    if (aside.has(j - 1) || !numberReader(body.map((r) => r[j] ?? '')).isNumber) continue;
    const role = j === market ? 'benchmark' : columnRole(head[j]);
    if (role === 'factor') shared.push(j); else if (role === 'benchmark' && bench < 0) { bench = j; shared.unshift(j); } else own.push(j);
  }
  const again = repeats(own.map((j) => ({ name: head[j], raw: body.map((r) => (r[j] ? Number(r[j]) : NaN)) }))).out;
  for (let i = own.length - 1; i >= 0; i--) if (again.has(i)) own.splice(i, 1);
  if (own.length < 2) return null;
  if (market > 0) head[market] = `market ${head[market]}`; // apart from its strategy column, the name alone must say what it is
  // Blanks stay blank: the checks leave those dates out, and count the ones that fall inside the strategy's record.
  const cell = (r, k) => { const s = r[k] ?? ''; return BLANK.test(s.trim()) ? '' : s; };
  const money = new Map(own.map((j) => [j, moneyHeading(first[j] ?? '', body.map((r) => cell(r, j)))]).filter(([, h]) => h));
  if (money.size) notes.push(inMoney([...money.keys()].map((j) => first[j]), shared.length > 0));
  const items = own.map((j) => (money.has(j) ? { id: first[j], csv: toCsv([head[0], money.get(j)], body.filter((r) => cell(r, j) !== '').map((r) => [r[0], cell(r, j)]), notes) } : { id: first[j] || `Column ${j + 1}`, csv: toCsv([j, ...shared].reduce((h, k) => [...h, head[k]], [head[0]]), body.map((r) => [r[0], cell(r, j), ...shared.map((k) => cell(r, k))]), notes) }));
  const names = items.map((x) => x.id);
  return { items, names, versions: names.some((n) => /^strategy$/i.test(n)) || names.slice(1).every((n) => VERSION.test(n)), notes: [...new Set(notes)] };
}

/**
 * The same results under two names are one strategy: screened twice, it would count as two that pass. Items are { id, csv, meta }, cleaned as
 * above. Gives the ones to screen, and the others as [id, the id it repeats]. Only an exact repeat counts, in the same unit and account.
 */
export function withoutRepeats(items) {
  const seen = new Map(), repeated = [];
  const unit = (head) => (head.toLowerCase().match(/%|pct|percent|bps|basis|log|ln\b|cum|running|equity|balance|benchmark|spy|market/g) || []).join();
  const items2 = items.filter(({ id, csv, meta }) => {
    const [head = '', ...rows] = String(csv).trim().split(/\r?\n/);
    const key = [unit(head), meta?.accountSize ?? '', ...rows.map((l) => l.split(',').map((c) => (c.trim() !== '' && Number.isFinite(Number(c)) ? Number(c) : c.trim())).join())].join('\n');
    if (rows.length > 1 && seen.has(key)) { repeated.push([id, seen.get(key)]); return false; }
    seen.set(key, id); return true;
  });
  return { items: items2, repeated };
}
