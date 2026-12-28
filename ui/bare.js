// Numbers as they come, pasted or in a file: one column out of a spreadsheet, a list from Python, JSON, or a Markdown table. Tables
// that hold dates are put into rows; a list without dates gets stand-in dates, and everything that shows them says so.

import { fromCode } from './code.js';
import { BLANK, tidy, unixDay } from './tidy.js';
import { parseReturnsCsv } from '../validate.js';

// A sign, a currency, digits with or without thousands marks, a percent; or a loss in brackets, as accountants write it.
const VALUE = /^\(?\s*[-+]?\s*[$€£¥]?\s*[-+]?(\d{1,3}([ ,.'’]\d{3})+|\d+)?([.,]\d+)?(e[-+]?\d+)?\s*[$€£¥%]?\s*\)?$/i;
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10);

/** One cell as a plain number (a percent keeps its sign), or null. `comma`: the comma is the decimal mark. */
function value(cell, comma) {
  const s = cell.trim().replace(/[−–]/g, '-'); if (!/\d/.test(s) || !VALUE.test(s)) return null;
  const digits = s.replace(/^[^\d.,]+/, '').replace(/[%)\s$€£¥'’]/g, ''), n = Number(comma ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, ''));
  return Number.isFinite(n) ? `${/^[^\d.,]*[-(]/.test(s) ? -n : n}${s.includes('%') ? '%' : ''}` : null;
}

/** Gains and losses with a currency sign, or far too large to be returns, are profits in money. A balance has no losses. */
const money = (cells, list) => list.some((x) => x.startsWith('-')) && !list.some((x) => x.endsWith('%')) && (cells.some((x) => /[$€£¥]/.test(x)) || list.map((x) => Math.abs(x)).sort((a, b) => a - b)[list.length >> 1] >= 5);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthOf = (s) => { const t = s.trim().toLowerCase(); return /^\d{1,2}$/.test(t) ? (+t >= 1 && +t <= 12 ? +t - 1 : -1) : /^[a-z]{3,9}\.?$/.test(t) ? MONTHS.indexOf(t.slice(0, 3)) : -1; };
const yearOf = (s) => (/^(19|20)\d\d$/.test(s.trim()) ? +s : null), empty = (s) => !s || /^([-–—]+|n\/?a|nan)$/i.test(s.trim());
const monthHead = (r) => MONTHS.every((m) => r.some((c) => /[a-z]/i.test(c) && MONTHS[monthOf(c)] === m));
/**
 * Monthly returns set out as fund fact sheets do, a row for each year and a column for each month, or with the year and
 * the month in columns of their own: { text, notes }, or null. Rows are lists of cells. Totals for the year are left
 * out, and so are empty or zero months before the first result and after the last. A month missing in between, a year
 * given twice or a cell that is no number means it is not such a table, and nothing is guessed.
 */
export function monthTable(rows) {
  const at = rows.findIndex((r) => monthHead(r) || (r.some((c) => /^year$/i.test(c.trim())) && r.some((c) => /^month$/i.test(c.trim()))));
  if (at < 0) return null;
  const head = rows[at].map((c) => c.trim()), body = rows.slice(at + 1).filter((r) => r.some((c) => c.trim())), found = new Map(), grid = MONTHS.map((m) => head.findIndex((c) => /[a-z]/i.test(c) && MONTHS[monthOf(c)] === m));
  const put = (y, m, cell) => { const k = y * 12 + m; if (found.has(k)) return false; found.set(k, empty(cell) ? '' : cell.trim()); return true; };
  if (grid[0] >= 0) {
    // An average or a footnote may follow the years; a row between them that names no year may hold results, so it is not skipped.
    const end = body.findIndex((r) => yearOf(r[0] || '') == null); if (end >= 0 && body.slice(end).some((r) => yearOf(r[0] || '') != null)) return null;
    for (const r of end < 0 ? body : body.slice(0, end)) { const y = yearOf(r[0] || ''); if (y == null || !grid.every((j, m) => put(y, m, r[j] ?? ''))) return null; }
  } else {
    const y = head.findIndex((c) => /^year$/i.test(c)), m = head.findIndex((c) => /^month$/i.test(c)), rest = head.map((_, j) => j).filter((j) => j !== y && j !== m); if (rest.length !== 1) return null;
    for (const r of body) { const a = yearOf(r[y] || ''), b = monthOf(r[m] || ''); if (a == null || b < 0 || !put(a, b, r[rest[0]] ?? '')) return null; }
  }
  const keys = [...found.keys()].sort((a, b) => a - b), cells = keys.map((k) => found.get(k)), comma = cells.some((c) => /,\d{1,2}(\D|$)/.test(c)) && !cells.some((c) => /\./.test(c));
  const v = cells.map((c) => (c === '' ? '' : value(c, comma))), real = (x) => x !== '' && x != null && parseFloat(x) !== 0;
  if (v.some((x) => x == null)) return null;
  const from = v.findIndex(real), to = v.findLastIndex(real); if (from < 0 || to - from < 1) return null;
  const list = v.slice(from, to + 1), months = keys.slice(from, to + 1); if (list.includes('') || months.some((k, i) => k !== months[0] + i)) return null;
  // Without a percent sign, 1.8 for a month is 1.8%: as a fraction it would be a gain of 180%.
  const size = list.map((x) => Math.abs(parseFloat(x))).sort((a, b) => a - b)[list.length >> 1], percent = list.some((x) => x.endsWith('%')) || size >= 0.2;
  const flat = v.filter((x, i) => x !== '' && (i < from || i > to)).length;
  const name = (k) => `${MONTHS[k % 12][0].toUpperCase()}${MONTHS[k % 12].slice(1)} ${Math.floor(k / 12)}`;
  return { text: `Date,Return\n${list.map((x, i) => `${iso(Date.UTC(Math.floor(months[i] / 12), (months[i] % 12) + 1, 0))},${x}${percent && !x.endsWith('%') ? '%' : ''}`).join('\n')}`, notes: [`Read as a table of months: ${list.length} monthly returns, ${name(months[0])} to ${name(months.at(-1))}.${flat ? ` ${flat === 1 ? 'One month' : `${flat} months`} of exactly 0 before the first result or after the last ${flat === 1 ? 'was' : 'were'} left out.` : ''}`] };
}
/** Text as rows of cells. A table copied from a page may have only spaces between its cells, which hides empty ones: then every row must be full. */
function cellsOf(lines) {
  const cut = lines.some((l) => l.includes('\t')) ? '\t' : lines.some((l) => l.includes(';')) ? ';' : lines.some((l) => /[a-z]\s*,\s*"?[a-z]/i.test(l)) ? ',' : /\s+/;
  return { rows: lines.map((l) => l.split(cut).map((c) => c.trim().replace(/^"(.*)"$/, '$1'))), spaced: typeof cut !== 'string' };
}
const ODD_MONTHS = { what: 'This looks like a table of months and years, but not every month could be placed.', how: 'Give each year one row and each month one number, with no month missing in between. If you copied it from a page, copy it into a spreadsheet first, or save it as CSV, so that empty months stay empty.' };

const YEAR_ROW = /^"?((?:19|20)\d\d)"?\s*[,;\t| ]\s*\S/, QUARTER_ROW = /^"?(?:(?:19|20)\d\d[\s/-]*Q[1-4]|Q[1-4][\s'/-]*(?:19|20)?\d\d)"?\s*[,;\t| ]\s*\S/i;
/**
 * One result a year or a quarter: { error } saying what is needed instead, or null. Years that follow each other look
 * like row numbers, and were once dropped as such, which turned 30 years into 30 days.
 */
function tooFewAYear(lines) {
  const all = lines.map((l) => l.trim().replace(/^\|\s*/, '')).filter((l) => l && !/^[|\s:-]+$/.test(l)), rows = all.filter((l) => /^"?(\d|Q[1-4]\W)/i.test(l)); if (rows.length < 3 || all.length - rows.length > 3) return null;
  const y = rows.map((l) => +(l.match(YEAR_ROW)?.[1] ?? NaN)), step = y[1] - y[0], years = Math.abs(step) === 1 && y.every((x, i) => i === 0 || x - y[i - 1] === step);
  const quarters = rows.every((l) => QUARTER_ROW.test(l)) || (years && /\bQ1\b.*\bQ4\b/i.test(all[0]));
  return years || quarters ? { error: { what: `This has one result for each ${quarters ? 'quarter' : 'year'}.`, how: 'Compass checks daily, weekly or monthly results. Export the same record by month or by day, then check it again.' } } : null;
}

// Columns that describe a trade or a bar can't be put in order as returns without dates, and a column of dates that could not be read is no result.
const NOT_RETURNS = /profit|p\s*&\s*l|\bpnl\b|price|size|qty|quantity|volume|lots?\b|^(open|high|low|close|symbol|side|type|id|no|#|date|time|timestamp|datetime|day|month|year|period|quarter|datum|fecha)$/i;
const unnamed = (k) => ({ what: `There are ${k} columns of numbers here with no dates and no names, so Compass can't tell which one is the strategy.`, how: 'Write a name above each column, such as strategy and benchmark, or keep only the strategy.' });
/**
 * Several columns side by side with no dates: { head, list } with each row's cells joined, { error } when nothing says
 * which column is which, or null when these are not columns. `read` turns cells into numbers. A list from code that was
 * wrapped over several lines has brackets, a comma at the end of a line or a shorter last line, and is still one list.
 */
function columns(lines, read) {
  if (lines.length < 4 || /[[\](){}]/.test(lines[0]) || lines.some((l) => /,$/.test(l))) return null;
  const cut = ['\t', ';', ',', /\s+/].find((d) => lines.at(-1).split(d).length > 1); if (!cut) return null;
  const rows = lines.map((l) => l.split(cut).map((c) => c.trim().replace(/^"(.*)"$/, '$1'))), k = rows.at(-1).length, named = rows[0].every((c) => /[a-z]/i.test(c) && value(c, false) == null), body = rows.slice(named ? 1 : 0);
  if (rows.some((r) => r.length !== k) || body.length <= k) return null;
  while (body.length > k && body[0].some((c) => BLANK.test(c))) body.shift();
  const v = read(body.flat()); if (!v || v.length !== body.length * k) return null;
  if (!named) return { error: unnamed(k) };
  return rows[0].some((c) => NOT_RETURNS.test(c)) ? null : { head: rows[0], list: body.map((_, i) => v.slice(i * k, (i + 1) * k).join(',')) };
}

/**
 * What was pasted: { error } when it is a table of months that can't be read, { text } when it is a table under other clothes, { title, list } when it is numbers without dates,
 * or null when it is neither and should be read as any other file.
 */
export function bare(text) {
  const code = fromCode(text); if (code) return code.error ? code : bare(code.text) || code;
  const t = String(text).trim();
  const { rows: cells, spaced } = cellsOf(t.split(/\r?\n/).filter((l) => l.trim())), top = cells.findIndex(monthHead), full = !spaced || cells.slice(top + 1).every((r) => r.length === cells[top]?.length);
  // Its years would pass for results in a plain list, so a table of months is read as one or not at all.
  const table = full ? monthTable(cells) : null; if (table) return table; if (top >= 0) return { error: ODD_MONTHS };
  const coarse = tooFewAYear(t.split(/\r?\n/)); if (coarse) return coarse;
  let lines = t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^Name:.*dtype|^dtype:/.test(l));
  if (lines.length > 2 && lines.every((l) => /^\|.*\|$/.test(l))) return { text: lines.filter((l) => !/^[|\s:-]+$/.test(l)).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()).join('\t')).join('\n') };
  // Row numbers in front, as pandas saves and prints them or as a numbered list, are not results.
  const num = lines.map((l) => l.match(/^"?(\d+)"?(?:[.):]?\s+|\s*[,;\t]\s*)(\S.*)$/)), from = num.findIndex(Boolean);
  if (from >= 0 && from < 2 && lines.length - from > 2 && num.slice(from).every((m, i) => m && +m[1] === +num[from][1] + i)) lines = lines.map((l, i) => (num[i] ? num[i][2] : l.replace(/^[^,;\t]*[,;\t]\s*/, ''))).filter((l, i) => num[i] || /[a-z]/i.test(l));
  lines = lines.map((l) => l.replace(/^"([^"]*)"$/, '$1'));
  const comma = (cells) => { const c = cells.filter((x) => /\d,\d/.test(x)); return c.length > 0 && !cells.some((x) => /\d,\d.*\./.test(x)) && c.some((x) => !/\d,\d{3}(\D|$)/.test(x) || /(^|\D)0,\d/.test(x)); };
  // The first day has no return yet, and code writes nan there. Anywhere else a missing number could hide a loss.
  const read = (all) => { const cells = all.slice(Math.max(0, all.findIndex((x) => !BLANK.test(x.trim())))), k = comma(cells), v = cells.map((x) => value(x, k)); return v.every((x) => x != null) && v.length > 1 ? v : null; };
  // One to a line, with or without a title above.
  const title = /[a-z]/i.test(lines[0] || '') && value(lines[0].split(/\s/)[0], false) == null && !/[,;\t[(]/.test(lines[0]) ? lines[0] : '', rows = title ? lines.slice(1) : lines;
  const down = rows.length > 1 && read(rows); if (down) return { title: money(rows, down) ? 'Profit' : title, list: down };
  // A clock's count of seconds, as charts and exchanges write it, is a date: an ordinary table.
  if (lines.length > 2 && lines.every((l) => /[,;\t ]/.test(l) && unixDay(l.split(/[,;\s]/)[0]))) return null;
  const beside = columns(lines, read); if (beside) return beside;
  // Or several to a line: a list from code, or one row out of a spreadsheet.
  const flat = rows.join(' ').replace(/^[\w. ]*(array|Series)?\s*\(?\s*\[/, '').replace(/\][^\]]*$/, '');
  if (/\d{4}-\d\d-\d\d|\d\/\d/.test(flat)) return null;
  const across = read(flat.split(/[;\s]+|,\s*/).filter(Boolean)); return across ? { title: money([], across) ? 'Profit' : title, list: across } : null;
}

export const EVERY = { day: 'trading day', week: 'week', month: 'month' };
/** The list as a table, one result after another from 1 January 2001: weekdays, Fridays or month ends. */
export function dated({ title, head, list }, every = 'day') {
  let t = Date.UTC(2001, 0, every === 'week' ? 5 : 1);
  const rows = list.map((x, i) => {
    if (every === 'month') return `${iso(Date.UTC(2001, i + 1, 0))},${x}`;
    const d = iso(t); t += every === 'week' ? 7 * DAY : DAY; while (every === 'day' && new Date(t).getUTCDay() % 6 === 0) t += DAY;
    return `${d},${x}`;
  });
  if (head) return `Date,${head.map((h) => h.replace(/[",]/g, ' ')).join(',')}\n${rows.join('\n')}`;
  return title ? `Date,${title.replace(/[",]/g, ' ')}\n${rows.join('\n')}` : rows.join('\n');
}
const standIn = (every, many) => `No dates were given, so each ${many ? 'row' : 'number'} counts as one ${EVERY[every]}, in order. The dates shown are stand-ins that start in 2001.`;

/** Which of several columns was taken for what, so that a wrong one is seen. */
function whichIsWhich(csv) {
  try {
    const p = parseReturnsCsv(csv), n = p.variants.length, name = (c) => c.name.replace(/ %$/, '');
    return [`“${name(p.strategy)}” was read as the strategy${p.benchmark ? `, compared with “${name(p.benchmark)}”` : ''}.${n ? ` The other ${n === 1 ? 'column counts as another version' : `${n} columns count as other versions`} tried.` : ''}`];
  } catch { return []; }
}
/** A list without dates, ready to check: `standIn` keeps what it was made from, so that it can be made again for another period. */
export function undated(list, every = 'day', percent = false) {
  const t = tidy(dated(list, every), { percent });
  // Its own note says which column was read: with stand-in dates there was no first column to speak of.
  return t.error ? t : { ...t, notes: [standIn(every, list.head), ...(list.head ? whichIsWhich(t.csv) : []), ...t.notes.filter((n) => !/first column was read as the date|^“strategy” was/.test(n))], standIn: { list, every, percent } };
}
/** What reading the table said, before what reading its columns said. A table of months has said that its figures are percents. */
export const withNotes = (t, notes) => (t.error || !notes ? t : { ...t, notes: [...notes, ...t.notes] });
/** A file's text: read as a table with dates if it can be, and only then as numbers without them. */
export function tidyFile(text) {
  const code = fromCode(text); if (code) return code.error ? code : tidyFile(code.text);
  const t = tidy(text);
  if (!t.error) try { parseReturnsCsv(t.csv); return t; } catch { /* the report says why, unless it is a list */ }
  const found = bare(text); if (!found) return t; if (found.error) return found;
  const u = found.list ? undated(found) : withNotes(tidy(found.text), found.notes); return u.error ? t : u;
}
/** Is this a table of months, or columns without dates? Its first column is then no date, and the file is read as one strategy. */
export const oneTable = (text) => { const b = bare(text); return !!(b?.error || b?.notes || b?.head); };
/** A workbook's sheet that holds one column of results and no dates, as text, or null. */
export function bareSheet(sheets) {
  for (const s of sheets) { const m = monthTable(s.map((r) => Array.from(r, (c) => String(c ?? '').trim()))); if (m) return { ...m, account: null }; }
  for (const s of sheets) { const text = s.map((r) => r.map((c) => String(c ?? '').trim()).filter(Boolean).join('\t')).filter(Boolean).join('\n'); if (bare(text)?.list) return { text, notes: [], account: null }; }
  return null;
}
