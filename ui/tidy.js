// Turns pasted cells or a file's text into the plain table the checker reads: ISO dates (oldest first), a header row and
// decimal points. It only changes how a value is written, never what it says, and lists every change in `notes`, which
// the page shows. Where the text can't settle the meaning, it says what is missing instead of guessing.
import { ORDERS, columnKind, columnRole, helperColumns, isOrderList, isTradeLog, notResults, priceFile, readAmount, sameBets } from '../validate.js';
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
const NUMERIC_DATE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?=$|[\sT,])/;
const WEEKDAY = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, year = (y) => (y.length === 4 ? y : `${+y < 70 ? 20 : 19}${y}`);
/** Seconds or milliseconds since 1970, between 2000 and 2040. */
export const unixDay = (c) => { const m = c.match(/^(\d{10}|\d{13})(\.\d+)?$/), t = m && +m[1] * (m[1].length === 10 ? 1000 : 1); return m && t > 946684800000 && t < 2208988800000 ? new Date(t).toISOString().slice(0, 10) : null; };
const DATE_NAME = /date|time|month|period|datum|fecha|^day$/i, monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
/** A month without a day: 2015-01, 01/2015, Jan 2015, 2015 Jan, or Jan-15 (`short`, which could also be a day). */
function monthCell(c) {
  let m = c.match(/^(\d{4})[-/ ]?M?(\d{1,2})$/i); if (m && (/^\d{4}\D/.test(c) || m[2].length === 2)) return { y: +m[1], m: +m[2], bare: /^\d+$/.test(c) };
  m = c.match(/^(\d{1,2})[-/](\d{4})$/); if (m) return { y: +m[2], m: +m[1] };
  m = c.match(/^([a-z]{3})[a-z]*\.?[\s,-]*(\d{4}|'?\d{2})$/i); if (m) return { y: +year(m[2].replace("'", '')), m: MONTHS.indexOf(m[1].toLowerCase()) + 1, short: m[2].length < 4 };
  m = c.match(/^(\d{4})[\s-]([a-z]{3})[a-z]*$/i); return m ? { y: +m[1], m: MONTHS.indexOf(m[2].toLowerCase()) + 1 } : null;
}
const sureMonth = (c) => { const x = monthCell(c); return !!x && !x.bare && !x.short && x.m >= 1 && x.m <= 12; };
/**
 * Dates that only a whole column can settle: months without a day, put at the month's end, and Excel's day numbers
 * (43831 is 1 January 2020), which are taken for dates only under a heading that says so. { dates, kind } or null.
 */
function wholeColumn(cells, head = '') {
  if (cells.length < 2) return null;
  const months = cells.map(monthCell);
  if (months.every((x) => x && x.m >= 1 && x.m <= 12 && x.y >= 1900 && x.y <= 2100)) {
    const n = months.map((x) => x.y * 12 + x.m), step = n[1] - n[0];
    if (months.some((x) => x.bare) && !DATE_NAME.test(head)) return null;
    if (months.some((x) => x.short) && !(Math.abs(step) === 1 && n.every((x, i) => !i || x - n[i - 1] === step))) return null;
    return { kind: 'month', dates: months.map((x) => monthEnd(x.y, x.m)) };
  }
  const v = cells.map((c) => (/^\d{5}([.,]\d+)?$/.test(c) ? parseInt(c, 10) : NaN)), way = Math.sign(v.at(-1) - v[0]);
  if (!DATE_NAME.test(head) || !v.every((x, i) => x > 20000 && x < 60000 && (!i || Math.sign(x - v[i - 1]) !== -way))) return null;
  return { kind: 'excel', dates: v.map((x) => new Date(Date.UTC(1899, 11, 30 + x)).toISOString().slice(0, 10)) };
}
/** How a column writes its dates: whether 03/04 is 3 April is decided by the whole column, not cell by cell. */
function dateReader(cells, likelyDayFirst = false) {
  const parts = cells.map((c) => c.replace(WEEKDAY, '').match(NUMERIC_DATE)).filter(Boolean);
  // 21-01-04 with the year first: the last part runs through the days while the first hardly changes. Not read, never guessed.
  const spread = (k) => new Set(parts.map((m) => m[k])).size, yearFirst = parts.some((m) => m[4].length === 2) && parts.length > 9 && spread(4) > 12 && spread(1) < spread(4) && !parts.some((m) => +m[4] > 31);
  // With no day above 12 to go by: dots mean day first (as in Germany); slashes and dashes are read month first.
  const dayFirst = parts.some((m) => +m[1] > 12) || (!parts.some((m) => +m[3] > 12) && parts.length > 0 && (likelyDayFirst || parts.every((m) => m[2] === '.')));
  const unsure = parts.length > 0 && !parts.some((m) => +m[1] > 12 || +m[3] > 12);
  const read = (raw) => {
    const c = raw.replace(WEEKDAY, '');
    let m = c.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return iso(m[1], +m[2], +m[3]);
    m = c.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return iso(m[1], +m[2], +m[3]);
    m = c.match(NUMERIC_DATE); if (m) return yearFirst ? null : dayFirst ? iso(year(m[4]), +m[3], +m[1]) : iso(year(m[4]), +m[1], +m[3]);
    m = c.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*\.?,?[\s-](\d{4}|\d{2})(?!\d)/i); if (m) return iso(year(m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    m = c.match(/^([a-z]{3})[a-z]*\.?\s(\d{1,2}),?\s(\d{4})/i); if (m) return iso(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    return unixDay(c);
  };
  return { read, dayFirst, unsure, numeric: parts.length > 0 };
}
/** No figure: an empty cell, or what Python, Excel and people write in one. The first day of a list of returns often has it. */
export const BLANK = /^(|[-–—]{1,3}|\.|n\/?a|<na>|nan|null|none|#(n\/a|div\/0!|value!|num!|ref!|null!|name\?))$/i;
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
  // Files joined end to end repeat the names between them.
  const again = /[a-z]/i.test(lines[0]) && !/\d{2}/.test(lines[0]);
  return lines.filter((l, i) => !i || !again || l !== lines[0]).map((l) => split(l, delim));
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
// ---------- a table that is right, but not laid out the way the checker reads it ----------
const COUNT = /^(|#|no\.?|row|index|unnamed: 0|level_0)$/i;
const TOTAL = /^(|(grand |sub ?)?totals?|sum|average|mean|net)\b/i, quoteCell = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
// Names brokers use for a closed trade's profit and the day it closed. In money only: a percent is not an amount.
const GAIN = [/^profit_abs$/i, /^(daily|day) (net )?(profit|pnl|p\s*[&/]\s*l)$/i, /^(profit|pnl|p\s*[&/]\s*l) (day|daily)$/i, /^closed p\s*[&/]?\s*l$/i, /^(total |realized )?gain\s*\/\s*loss( amount)?(\s*\(?(\$|usd)\)?)?$/i,
  /^net\s*\(?\p{Sc}\)?$/iu, /^(net_|realized_|closed_|trade_)+(pnl|pl|profit)(_usd)?$/i, /^(pnl|profit)_usd$/i];
const CLOSED = [/^close_date$/i, /^(closed?|closing|exit|sold)[ _](date|time)\s*(\(.*\))?$/i, /^date (sold|closed)$/i, /^trade time\s*\(.*\)$/i, /^(closed?|exit(ed)?)[ _]?at$/i];
const STAMP = /^(date[ _]?time|time[ _]?stamp)([ _]?utc)?\s*(\(.*\))?$/i; // the only date in a row of profit: when it was made
const FILLS = { what: 'This is a list of single fills. Some open a position and hold no profit, so they can’t be counted as trades.', how: 'Export the closed positions instead: one row for each, with its profit and the day it closed.' };
/** A table drawn with bars, as chat assistants and databases print one: | date | return |. Its rules of dashes are left out. */
function piped(text) {
  const rows = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => /^\|.*\|$/.test(l)); if (rows.length < 3 || !/^\s*[|+]/.test(text)) return text;
  return rows.filter((l) => !/^[|\s:+-]+$/.test(l)).map((l) => l.slice(1, -1).split('|').map((c) => quoteCell(c.trim())).join(',')).join('\n');
}
/** Dates kept in three columns (Year, Month, Day), put together in one, first. Gives the lines, or null when there are none. */
function joinDate(lines) {
  const delim = ['\t', ';', ','].find((d) => split(lines[0] ?? '', d).length > 3); if (!delim) return null;
  const [head, ...rows] = lines.map((l) => split(l, delim)), at = ['year', 'month', 'day'].map((n) => head.findIndex((h) => h.toLowerCase() === n));
  const part = (r) => at.map((j) => (r[j] ?? '').trim()), fits = ([y, m, d]) => /^(19|20)\d\d$/.test(y) && +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31;
  if (at.includes(-1) || rows.length < 2 || !rows.every((r) => fits(part(r)))) return null;
  const rest = (r) => r.filter((_, j) => !at.includes(j)), line = (cells) => cells.map((c) => (c.includes(delim) || c.includes('"') ? `"${c.replace(/"/g, '""')}"` : c)).join(delim);
  return [line(['Date', ...rest(head)]), ...rows.map((r) => { const [y, m, d] = part(r); return line([`${y}-${String(+m).padStart(2, '0')}-${String(+d).padStart(2, '0')}`, ...rest(r)]); })];
}
/**
 * Finds the table in a file and puts its dates first: lines above the names, totals below, a column of row numbers, dates in a
 * later column, a broker's own column names, a file of prices. Gives { text, notes }, or { error }. A file that already reads
 * well comes back exactly as it was.
 */
function straighten(raw) {
  const text = piped(String(raw ?? '')).replace(/^(\uFEFF?\s*)#(?=\s*[,;\t])/, '$1No.'); // a column of row numbers called "#", not a comment
  const same = { text, notes: [] }, notes = [];
  if (/^\s*\{/.test(text) || platformTrades(table(text))) return same;
  let lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  const whole = joinDate(lines), joined = !!whole; if (whole) { lines = whole; notes.push('The dates were put together from the year, month and day columns.'); }
  const isDate = (c) => !!dateReader([c ?? '']).read(c ?? '') || /^\d{1,2}([./-])\d{1,2}\1(\d{4}|\d{2})(?=$|[\sT,])/.test(c ?? '') || sureMonth(c ?? '');
  let at = -1, delim = ',';
  for (let i = 0; i < Math.min(40, lines.length - 2) && at < 0; i++) for (const d of ['\t', ';', ',']) {
    const [h, a, b] = [0, 1, 2].map((k) => split(lines[i + k], d));
    if (h.length > 1 && a.length === h.length && b.length === h.length && !h.some(isDate) && a.some((c, j) => isDate(c) && isDate(b[j]))) { at = i; delim = d; break; }
  }
  if (at < 0) return same;
  if (at) notes.push(`${at === 1 ? 'One line' : `${at} lines`} above the table ${at === 1 ? 'was' : 'were'} left out.`);
  let [head, ...rows] = lines.slice(at).map((l) => split(l, delim)), changed = at > 0 || joined;
  const keep = (js) => { head = js.map((j) => head[j]); rows = rows.map((r) => js.map((j) => r[j] ?? '')); changed = true; };
  const done = () => (changed ? { text: [head, ...rows].map((r) => r.map(quoteCell).join(',')).join('\n'), notes } : same);
  if (isOrderList(head)) return done();
  const csvHead = () => head.map(quoteCell).join(',');
  if (!isTradeLog(csvHead())) {
    if (head.some((h) => /^realized profit$/i.test(h)) && head.some((h) => /^side$/i.test(h))) return { error: FILLS };
    const pick = (list) => list.map((re) => head.findIndex((h) => re.test(h))).find((j) => j >= 0) ?? -1;
    const own = head.findIndex((h) => isTradeLog(`${quoteCell(h)},Close time`)), p = own >= 0 ? own : pick(GAIN); let c = pick(CLOSED);
    const dated = p >= 0 && c < 0 && isTradeLog(head.map((h, j) => quoteCell(j === p ? 'Profit' : h)).join(','));
    if (dated) { notes.push(`“${head[p]}” was read as money made that day.`); head[p] = 'Profit'; changed = true; }
    if (p >= 0 && c < 0 && !dated) { // no name says when a trade closed, but nothing in its row can be later
      const days = head.map((_, j) => { const cells = rows.map((r) => r[j] ?? ''); if (j === p || cells.filter(isDate).length < rows.length * 0.9) return null; const d = dateReader(cells); return cells.map((x) => d.read(x) || ''); });
      const when = head.map((_, j) => j).filter((j) => days[j]);
      if (when.length > 1) c = when.find((j) => when.every((k) => rows.every((_, i) => days[j][i] >= days[k][i]))) ?? -1;
      if (when.length === 1 && STAMP.test(head[when[0]])) c = when[0];
      if (c < 0 && when.length && !head.some((h) => /\b(rets?|returns?|equity|balance|nav)\b/i.test(h.replace(/_/g, ' ')))) return { error: { what: `“${head[p]}” holds the profit of each trade, but it is not clear which column says when the trade closed.`, how: 'Name that column “close time”, then try again.' } };
    }
    if (p >= 0 && c >= 0) { notes.push(`Each trade’s profit was read from “${head[p]}”, on the day in “${head[c]}”.`); head = head.map((h, j) => (j === p ? (/^net/i.test(h) ? 'Net profit' : 'Profit') : j === c ? 'Close time' : h)); changed = true; }
  }
  if (isTradeLog(csvHead())) return done();
  let k = head.findIndex((_, j) => rows.filter((r) => isDate(r[j])).length >= rows.length * 0.9); if (k < 0) return done();
  while (rows.length > 2 && !isDate(rows.at(-1)[k]) && TOTAL.test(rows.at(-1)[k] ?? '')) { rows.pop(); changed = true; if (!notes.includes('The totals at the end were left out.')) notes.push('The totals at the end were left out.'); }
  if (k > 0 && COUNT.test(head[0]) && rows.every((r, i) => +r[0] === +rows[0][0] + i)) { keep(head.map((_, j) => j).slice(1)); k--; notes.push('The first column only numbers the rows, so it was left out.'); }
  if (k > 0) {
    // With other figures beside it, a table like this could be judged on the wrong one. Only a column that says what it is counts.
    const figures = head.map((_, j) => j).filter((j) => j !== k && numberReader(rows.map((r) => r[j] ?? '')).isNumber);
    const named = figures.filter((j) => columnRole(head[j]) !== 'strategy' || /\b(rets?|returns?|strategy|equity|balance|nav)\b/i.test(head[j].replace(/_/g, ' ')));
    const use = figures.length === 1 ? figures : named.some((j) => columnRole(head[j]) === 'strategy') ? named : [];
    if (!use.length) return { error: { what: `The dates are in “${head[k]}”, but no column says that it holds returns, a balance or the profit of each trade.`, how: 'Keep the date column and the one to check, or name that column “returns”, “balance” or “profit”.' } };
    // A column of names (a symbol, a strategy) means several records in one table: keep it, so that they are told apart.
    const names = head.map((_, j) => j).filter((j) => j !== k && !figures.includes(j) && new Set(rows.map((r) => r[j])).size > 1);
    keep([k, ...names, ...use]); notes.push(`The dates were read from “${head[0]}”.`);
  }
  const rest = head.slice(1);
  const bars = priceFile(rest, rest.map((_, j) => rows.map((r) => r[j + 1] ?? ''))); if (bars?.error) return bars;
  if (bars) { keep([0, ...bars.use.map((j) => j + 1)]); notes.push(`This is a file of prices${bars.studies ? ' and indicators' : ''}, so the check is of buying and holding, from “${head[1]}”.`); }
  return done();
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
  for (const t of tables) {
    const first = Math.min(...t.map((r) => { const i = r.findIndex((c) => c !== ''); return i < 0 ? 99 : i; })), rows = t.map((r) => r.slice(first)), { read } = dateReader(rows.map((r) => r[0] ?? ''));
    const dated = rows.map((r) => !!read(r[0] ?? '') && r.slice(1).some((c) => c !== '')), from = dated.indexOf(true); if (from < 0) continue;
    let to = from; while (dated[to]) to++;
    if (to - from >= 2 && (!best || to - from > best.length - 1)) best = rows.slice(Math.max(0, from - 1), to);
  }
  if (!best) return null;
  const wide = Math.max(...best.map((r) => r.length));
  return { text: csv(best.map((r) => Array.from({ length: wide }, (_, j) => r[j] ?? ''))), notes: [], account: null };
}

const CUMULATIVE = /^(cum(\.|ulative|ulated)?|total)[ _]*(strategy[ _]*)?(rets?|returns?)\b/i, CUM_MONEY = /^cum(\.|ulative|ulated)?[ _]*(net[ _]*)?(pnl|p\s*[&/]\s*l|profit)\b/i;
const NOT_RESULTS = /^(max[ _]*)?draw ?downs?\b|^dd$|^(positions?|signals?|exposure|weights?|leverage|turnover|volume)$/i;
const variance = (v) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length; };
/**
 * What a column's figures are, where the figures themselves settle it. In a running total each value builds on the one before,
 * so the steps are tiny beside the whole. In returns the steps are as large as the values. Changes `body`, and says so.
 *   basis points -> percent; 1.004 for a gain of 0.4% -> 0.004; a running total of returns -> the balance it describes
 */
function meaning(head, body, notes) {
  const aside = helperColumns(head.slice(1)), tidyNumber = (x) => String(Number(x.toPrecision(12)));
  for (let j = 1; j < head.length; j++) {
    if (aside.has(j - 1) || columnRole(head[j]) === 'factor') continue;
    const at = body.map((r, i) => (r[j] !== '' && r[j] != null && Number.isFinite(Number(r[j])) ? i : -1)).filter((i) => i >= 0), v = at.map((i) => Number(body[i][j])), name = head[j];
    if (v.length < 20) continue;
    const write = (f) => at.forEach((i, k) => { body[i][j] = tidyNumber(f(v[k])); });
    if (/(^|[ _(])(bps?|basis points?)\)?$/i.test(name)) { write((x) => x / 100); head[j] += ' %'; notes.push(`“${name}” was read as basis points: 100 is 1%.`); continue; }
    if (/(^|[ _(])(log|ln)[ _-]*(daily[ _]*)?(rets?|returns?)\b/i.test(name) && !CUMULATIVE.test(name)) { const k = columnKind(name, v) === 'percent' ? 100 : 1; write((x) => k * Math.expm1(x / k)); notes.push(`“${name}” was read as log returns and turned into plain ones.`); continue; }
    const steps = v.slice(1).map((x, i) => x - v[i]), all = variance(v), moves = variance(steps), kind = columnKind(name, v), mid = [...v].sort((a, b) => a - b)[v.length >> 1];
    if (kind === 'equity' && Math.abs(mid - 1) < 0.05 && moves > all && (v.length >= 60 || /ret|growth|factor/i.test(name))) { write((x) => x - 1); notes.push(`“${name}” was read as growth for each period: 1.004 is a gain of 0.4%.`); continue; }
    const percent = kind === 'percent', named = CUMULATIVE.test(name), scale = percent ? 100 : 1, typical = steps.map((x) => Math.abs(x) / scale).sort((a, b) => a - b)[steps.length >> 1];
    // An interest rate drifts slowly too, but no account makes 5% every single period: only a total gets that large.
    const size = v.reduce((a, x) => a + Math.abs(x), 0) / v.length / scale;
    // Once a total has passed 50% it has the size of a balance. But a total starts near 0, and a balance does not.
    // Single returns give steps with twice the variance of the values. A name that says "cumulative" is believed well short of that,
    // or a flat strategy's total would be read as a return of that size every day.
    const doubt = /^cum/i.test(name) ? 1 : named ? 0.5 : 0.05;
    const balance = kind === 'equity' && !(v[0] < 0.2 && /cum|total|ret/i.test(name));
    if (balance || !(all > 0) || !(moves < doubt * all) || (!named && v.length < 100) || typical > 0.05 || size < (/^cum/i.test(name) ? 0 : 0.05) || v.some((x) => x / scale <= -1)) continue;
    write((x) => 1 + x / scale); if (percent) head[j] = name.replace(/\s*\(?%\)?|[ _]*\b(pct|percent)\b/gi, '') || 'strategy';
    notes.push(`“${name}” was read as a running total${named ? '' : ', because each value builds on the one before'}. Each period’s return was worked out from it.`);
  }
}

const TIME_COLUMN = /^<?(time|hour|uhrzeit|hora)>?$/i;
/** The time of day in a cell, in milliseconds, or null. */
function clock(c) {
  if (unixDay(c)) return Number(c) * (/^\d{10}(\D|$)/.test(c) ? 1000 : 1) % 864e5;
  const m = c.match(/(?:^|[\sT,])(\d{1,2}):(\d\d)(?::(\d\d(?:\.\d+)?))?\s*(?:([ap])\.?m)?/i); if (!m) return null;
  return ((m[4] ? (+m[1] % 12) + (/p/i.test(m[4]) ? 12 : 0) : +m[1]) * 3600 + +m[2] * 60 + +(m[3] || 0)) * 1000;
}
/**
 * Hourly results, or any others with several times in a day, as one row a day: returns are compounded and a balance is the
 * day's last. The checks count days, and 24 rows a day would pass for 24 days. Only times tell the rows of a day apart, so
 * without them, or with the same time twice, a repeated date stays the problem it was.
 */
function perDay(head, body, notes) {
  const same = { head, body }, keys = new Set(body.map((r) => `${r[0]} ${r.at}`));
  if (new Set(body.map((r) => r[0])).size === body.length || keys.size < body.length || !body.every((r) => /^\d{4}-\d\d-\d\d$/.test(r[0]))) return same;
  const time = head.findIndex((h, j) => j && TIME_COLUMN.test(h)), rows = [...body].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a.at - b.at)), number = (c) => (c === '' || c == null ? NaN : Number(c));
  const ways = head.map((h, j) => {
    if (!j || j === time) return null;
    const cells = rows.map((r) => r[j] ?? ''); if (cells.every((c) => c === cells[0]) && Number.isNaN(number(cells[0]))) return 'text';
    return cells.every((c) => c === '' || Number.isFinite(Number(c))) ? columnKind(h, cells.map(number)) : 'mixed';
  });
  if (ways.includes('mixed')) return same;
  const days = new Map(); for (const r of rows) days.has(r[0]) ? days.get(r[0]).push(r) : days.set(r[0], [r]);
  const one = (list, j) => {
    const v = list.map((r) => r[j] ?? ''), scale = ways[j] === 'percent' ? 100 : 1; if (ways[j] === 'text') return v[0];
    if (ways[j] === 'equity') return v.findLast((x) => x !== '') ?? '';
    // A gap inside a day can hide a loss, so the day is left without a figure, and counted.
    return v.includes('') ? '' : String(Number(((v.reduce((a, x) => a * (1 + Number(x) / scale), 1) - 1) * scale).toPrecision(12)));
  };
  const keep = (r) => r.filter((_, j) => j !== time), out = [...days].map(([d, list]) => keep([d, ...head.slice(1).map((_, k) => one(list, k + 1))]));
  notes.push(`There are several results a day, so ${rows.length.toLocaleString('en-US')} rows became ${out.length.toLocaleString('en-US')} days, each with ${ways.includes('equity') ? (ways.some((w) => w === 'returns' || w === 'percent') ? 'its returns compounded and its last balance' : 'its last balance') : 'its returns compounded'}.`);
  return { head: keep(head), body: out };
}

/** Rewrite a table's dates (first column) and numbers. How each column is written is settled from the whole column. */
function clean(head, rows, percent, notes) {
  head = [...head];
  const d = dateReader(rows.map((r) => r[0])), whole = wholeColumn(rows.map((r) => r[0]), head[0]), dates = whole?.dates ?? rows.map((r) => d.read(r[0]));
  if (whole) notes.push(whole.kind === 'month' ? 'The dates give only the month, so each result was put at the month’s end.' : `“${head[0]}” was read as Excel’s day numbers.`);
  else if (d.numeric && d.dayFirst) notes.push('Dates were read with the day first.');
  else if (d.unsure) notes.push('Dates like 03/04 were read with the month first. If yours put the day first, write them as 2024-04-03.');
  else if (dates.some((x, i) => x && !/^\d/.test(rows[i][0]))) notes.push('Dates written with month names were read.');
  const time = head.findIndex((h, j) => j && TIME_COLUMN.test(h)), times = rows.map((r) => clock(time > 0 ? r[time] ?? '' : r[0]) ?? 0);
  const body = rows.map((r, i) => Object.assign([dates[i] || r[0], ...r.slice(1)], { at: times[i] }));
  for (let j = 1; j < head.length; j++) {
    const c = numberReader(body.map((r) => r[j] ?? '')); if (!c.isNumber) continue;
    const named = /%|pct|percent/i.test(head[j]);
    if (c.decimal) notes.push(`“${head[j]}” uses decimal commas.`);
    if (c.pct && !named) notes.push(`“${head[j]}” was read as percents.`);
    if ((c.pct || percent) && !named) head[j] += ' %';
    body.forEach((r, i) => { r[j] = BLANK.test(c.plain[i]) ? '' : c.plain[i]; });
  }
  // Read oldest first, which is the order a running total was built in.
  const day = (r) => (/^\d{4}-\d\d-\d\d$/.test(r[0]) ? r[0] : ''), falling = body.length > 1 && day(body[0]) > day(body.at(-1));
  meaning(head, falling ? [...body].reverse() : body, notes);
  return { head, body };
}
/** One strategy's rows as CSV, oldest first. */
function toCsv(head, body, notes) {
  ({ head, body } = perDay(head, body, notes));
  const day = (r) => (/^\d{4}-\d\d-\d\d$/.test(r[0]) ? r[0] : null);
  if (body.length > 1 && body.every((r, i) => day(r) && (!i || day(r) < day(body[i - 1])))) { body.reverse(); notes.push('The newest row came first, so the order was turned around.'); }
  return [head, ...body].map((r) => r.map((c) => c.replace(/[,\n]/g, ' ')).join(',')).join('\n');
}
/**
 * Many strategies in one table, named by a strategy_id column: { items: [{ id, csv }], notes }, or null when the text holds
 * one strategy. The table is cleaned before it is split, so every strategy's dates are read the same way.
 */
export function tidyMany(raw) {
  const { text, notes: read, error } = straighten(raw); if (error) return null;
  if (platformTrades(table(text)) || isOrderList(table(text)[0] ?? [])) return null;
  if (isTradeLog(text)) { const t = tidy(text), items = splitBatchCsv(t.csv); return items.length ? { items, notes: [...read, ...t.notes] } : null; }
  const [first = [], ...rows] = table(text), k = rows.length ? strategyColumn(first, rows) : -1;
  if (k < 0) return null;
  const rest = (r) => r.filter((_, j) => j !== k), notes = [], groups = new Map();
  const { head, body } = clean(rest(first), rows.map(rest), false, notes);
  body.forEach((r, i) => { const id = (rows[i][k] || '').trim(); if (id) groups.has(id) ? groups.get(id).push(r) : groups.set(id, [r]); });
  return { items: [...groups].map(([id, b]) => ({ id, csv: toCsv(head, b, notes) })), notes: [...new Set([...read, ...notes])] };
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
export function tidy(raw, { percent = false } = {}) {
  if (/^\s*\{/.test(raw)) return leanResult(raw);
  const { text, notes: read, error } = straighten(raw); if (error) return { error };
  let rows = table(text);
  if (!rows.length) return { error: { what: 'There is nothing to read yet.', how: 'Copy a date column and a returns column, then paste them.' } };
  const known = platformTrades(rows); if (known) return known;
  if (isOrderList(rows[0])) return { error: ORDERS };
  const notes = [...read], q = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  // A trade log keeps its rows and columns. Only its dates are rewritten, where they put the day first.
  if (isTradeLog(text)) {
    const [head, ...body] = rows, commas = []; let turned = false;
    if (['Entry Time', 'Exit Time', 'Symbols', 'Order Ids'].every((n) => head.includes(n))) notes.push('Read as QuantConnect’s closed trades. “Download Results” on its Overview tab gives a better check: it includes open positions, the benchmark and the real balance.');
    // A file saved with decimal commas ("95,90 $") comes from a place that also writes the day first.
    if (!text.split(/\r?\n/, 1)[0].includes(',')) head.forEach((name, j) => {
      const c = numberReader(body.map((r) => r[j] ?? '')); if (!c.isNumber || !c.decimal) return;
      body.forEach((r, i) => { if (j < r.length) r[j] = c.plain[i]; }); commas.push(`“${name}”`);
    });
    if (commas.length) notes.push(`${commas.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${commas.length === 1 ? 'uses' : 'use'} decimal commas.`);
    head.forEach((_, j) => {
      const cells = body.map((r) => r[j] ?? ''), d = dateReader(cells, commas.length > 0);
      const short = d.numeric && cells.some((c) => c.match(NUMERIC_DATE)?.[4].length === 2), words = !d.numeric && /date|time|close|exit/i.test(head[j]) && cells.some((c) => /[a-z]{3}/i.test(c) && d.read(c));
      if (!words && (!d.numeric || !(d.dayFirst || short))) return;
      body.forEach((r) => { const to = d.read(r[j] ?? ''); if (to) r[j] = NUMERIC_DATE.test(r[j]) ? r[j].replace(NUMERIC_DATE, to) : to; });
      turned = true; if (d.numeric) { const how = d.dayFirst ? 'Dates were read with the day first.' : d.unsure ? 'Dates like 03/04 were read with the month first.' : ''; if (how && !notes.includes(how)) notes.push(how); }
    });
    return turned || commas.length ? { csv: [head, ...body].map((r) => r.map(q).join(',')).join('\n'), notes } : { csv: text, notes };
  }
  if (rows.every((r) => r.length < 2)) return { error: { what: 'Only one column was found.', how: 'Copy the date column together with the returns: the checks need to know when each return happened.' } };
  const first = dateReader(rows.map((r) => r[0]));
  if (first.read(rows[0][0]) || wholeColumn(rows.map((r) => r[0]))) {
    if (rows[0].length > 2) return { error: { what: `There are ${rows[0].length} columns and no names.`, how: 'Copy the row of column names too, so that the strategy, its benchmark and other versions are not mixed up.' } };
    rows = [['date', 'strategy'], ...rows]; notes.push('There was no row of column names, so the first column was read as the date and the second as the strategy.');
  }
  if (rows[0].length === 2 && NOT_RESULTS.test(rows[0][1])) return { error: { what: `“${rows[0][1]}” does not say what was made or lost each day.`, how: 'Export the returns, the balance or the closed trades instead.' } };
  const { head, body } = clean(rows[0], rows.slice(1), percent, notes);
  // A running total of money: each day's profit is the step from the day before.
  if (head.length === 2 && CUM_MONEY.test(head[1]) && !/%|pct|percent/i.test(head[1]) && body.every((r) => Number.isFinite(Number(r[1])) && r[1] !== '')) {
    const rising = [...body].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); let was = 0;
    const each = rising.map((r) => { const x = Number(r[1]) - was; was = Number(r[1]); return [r[0], String(Number(x.toFixed(6)))]; });
    if (rising.every((r) => first.read(r[0]))) { notes.push(`“${head[1]}” was read as a running total of money, so each day’s profit is the step from the day before.`); return { csv: ['Date,Profit', ...each.map((r) => r.join(','))].join('\n'), notes }; }
  }
  return { csv: toCsv(head, body, notes), notes };
}

const VERSION = /^((v|ver|version|variant|var|param|params|run|trial|config|setting|set)[\s_-]*\d*|-?[\d.]+)$/i;
/**
 * A table with several return columns: { items: [{ id, csv }], names, versions, notes }, or null when it has fewer than two.
 * Each column becomes a strategy of its own, with the benchmark and factor columns beside it. `versions` says that the names
 * look like versions of one strategy instead (date,strategy,v1,v2); the page lets the person choose, since the text can't tell.
 */
export function tidyColumns(raw) {
  const { text, notes: read, error } = straighten(raw); if (error) return null;
  if (isTradeLog(text) || platformTrades(table(text)) || isOrderList(table(text)[0] ?? [])) return null;
  const [first = [], ...rows] = table(text);
  if (rows.length < 2 || first.length < 3 || dateReader([first[0]]).read(first[0]) || strategyColumn(first, rows) >= 0) return null;
  const notes = [], { head, body } = clean(first, rows, false, notes);
  let bench = -1; const shared = [], own = [], aside = helperColumns(head.slice(1));
  const figures = head.map((_, j) => j).filter((j) => j && !aside.has(j - 1) && numberReader(body.map((r) => r[j] ?? '')).isNumber), not = notResults(figures.map((j) => ({ name: head[j], raw: body.map((r) => (BLANK.test((r[j] ?? '').trim()) ? NaN : Number(r[j]))) })));
  for (const i of not) aside.add(figures[i] - 1);
  for (let j = 1; j < head.length; j++) {
    if (aside.has(j - 1) || !numberReader(body.map((r) => r[j] ?? '')).isNumber) continue;
    const role = columnRole(head[j]);
    if (role === 'factor') shared.push(j); else if (role === 'benchmark' && bench < 0) { bench = j; shared.unshift(j); } else own.push(j);
  }
  // One strategy at several sizes is not several strategies.
  const values = (j) => body.map((r) => Number(r[j]) || 0);
  if (own.length < 2 || own.slice(1).every((j) => sameBets(values(own[0]), values(j)))) return null;
  // Blanks stay blank: the checks leave those dates out, and count the ones that fall inside the strategy's record.
  const cell = (r, k) => { const s = r[k] ?? ''; return BLANK.test(s.trim()) ? '' : s; };
  const items = own.map((j) => ({ id: first[j] || `Column ${j + 1}`, csv: toCsv([j, ...shared].reduce((h, k) => [...h, head[k]], [head[0]]), body.map((r) => Object.assign([r[0], cell(r, j), ...shared.map((k) => cell(r, k))], { at: r.at })), notes) }));
  const names = items.map((x) => x.id);
  return { items, names, versions: names.some((n) => /^strategy$/i.test(n)) || names.slice(1).every((n) => VERSION.test(n)), notes: [...new Set([...read, ...notes])] };
}
