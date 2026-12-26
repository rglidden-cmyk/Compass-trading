// Numbers as they come, pasted or in a file: one column out of a spreadsheet, a list from Python, JSON, or a Markdown table. Tables
// that hold dates are put into rows; a list without dates gets stand-in dates, and everything that shows them says so.

import { tidy } from './tidy.js';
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

/** JSON made of numbers, of [date, number] pairs, or of { date: number }: { list } or { text }, or null. */
function json(text) {
  let v; try { v = JSON.parse(text); } catch { return null; }
  const pairs = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.entries(v) : [];
  if (pairs.length < 2) return null;
  if (pairs.every((x) => typeof x === 'number')) return { list: pairs.map(String) };
  return pairs.every((x) => Array.isArray(x) && x.length === 2 && /^\d{4}-\d\d-\d\d/.test(x[0]) && typeof x[1] === 'number') ? { text: pairs.map(([d, x]) => `${d.slice(0, 10)},${x}`).join('\n') } : null;
}

/**
 * What was pasted: { text } when it is a table under other clothes, { title, list } when it is numbers without dates,
 * or null when it is neither and should be read as any other file.
 */
export function bare(text) {
  const t = String(text).trim(), j = /^[[{]/.test(t) ? json(t) : null; if (j) return j.text ? j : { title: money([], j.list) ? 'Profit' : '', list: j.list };
  let lines = t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^Name:.*dtype|^dtype:/.test(l));
  if (lines.length > 2 && lines.every((l) => /^\|.*\|$/.test(l))) return { text: lines.filter((l) => !/^[|\s:-]+$/.test(l)).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()).join('\t')).join('\n') };
  // Row numbers in front, as pandas saves and prints them or as a numbered list, are not results.
  const num = lines.map((l) => l.match(/^"?(\d+)"?(?:[.):]?\s+|\s*[,;\t]\s*)(\S.*)$/)), from = num.findIndex(Boolean);
  if (from >= 0 && from < 2 && lines.length - from > 2 && num.slice(from).every((m, i) => m && +m[1] === +num[from][1] + i)) lines = lines.map((l, i) => (num[i] ? num[i][2] : l.replace(/^[^,;\t]*[,;\t]\s*/, ''))).filter((l, i) => num[i] || /[a-z]/i.test(l));
  lines = lines.map((l) => l.replace(/^"([^"]*)"$/, '$1'));
  const comma = (cells) => { const c = cells.filter((x) => /\d,\d/.test(x)); return c.length > 0 && !cells.some((x) => /\d,\d.*\./.test(x)) && c.some((x) => !/\d,\d{3}(\D|$)/.test(x) || /(^|\D)0,\d/.test(x)); };
  const read = (cells) => { const k = comma(cells), v = cells.map((x) => value(x, k)); return v.every((x) => x != null) && v.length > 1 ? v : null; };
  // One to a line, with or without a title above.
  const title = /[a-z]/i.test(lines[0] || '') && value(lines[0].split(/\s/)[0], false) == null && !/[,;\t[(]/.test(lines[0]) ? lines[0] : '', rows = title ? lines.slice(1) : lines;
  const down = rows.length > 1 && read(rows); if (down) return { title: money(rows, down) ? 'Profit' : title, list: down };
  // Or several to a line: a list from code, or one row out of a spreadsheet.
  const flat = rows.join(' ').replace(/^[\w. ]*(array|Series)?\s*\(?\s*\[/, '').replace(/\][^\]]*$/, '');
  if (/\d{4}-\d\d-\d\d|\d\/\d/.test(flat)) return null;
  const across = read(flat.split(/[;\s]+|,\s*/).filter(Boolean)); return across ? { title: money([], across) ? 'Profit' : title, list: across } : null;
}

export const EVERY = { day: 'trading day', week: 'week', month: 'month' };
/** The list as a table, one result after another from 1 January 2001: weekdays, Fridays or month ends. */
export function dated({ title, list }, every = 'day') {
  let t = Date.UTC(2001, 0, every === 'week' ? 5 : 1);
  const rows = list.map((x, i) => {
    if (every === 'month') return `${iso(Date.UTC(2001, i + 1, 0))},${x}`;
    const d = iso(t); t += every === 'week' ? 7 * DAY : DAY; while (every === 'day' && new Date(t).getUTCDay() % 6 === 0) t += DAY;
    return `${d},${x}`;
  });
  return title ? `Date,${title.replace(/[",]/g, ' ')}\n${rows.join('\n')}` : rows.join('\n');
}
const standIn = (every) => `No dates were given, so each number counts as one ${EVERY[every]}, in order. The dates shown are stand-ins that start in 2001.`;

/** A list without dates, ready to check: `standIn` keeps what it was made from, so that it can be made again for another period. */
export function undated(list, every = 'day', percent = false) {
  const t = tidy(dated(list, every), { percent });
  // Its own note says which column was read: with stand-in dates there was no first column to speak of.
  return t.error ? t : { ...t, notes: [standIn(every), ...t.notes.filter((n) => !/first column was read as the date|^“strategy” was/.test(n))], standIn: { list, every, percent } };
}
/** A file's text: read as a table with dates if it can be, and only then as numbers without them. */
export function tidyFile(text) {
  const t = tidy(text);
  if (!t.error) try { parseReturnsCsv(t.csv); return t; } catch { /* the report says why, unless it is a list */ }
  const found = bare(text); if (!found) return t;
  const u = found.list ? undated(found) : tidy(found.text); return u.error ? t : u;
}
/** A workbook's sheet that holds one column of results and no dates, as text, or null. */
export function bareSheet(sheets) {
  for (const s of sheets) { const text = s.map((r) => r.map((c) => String(c ?? '').trim()).filter(Boolean).join('\t')).filter(Boolean).join('\n'); if (bare(text)?.list) return { text, notes: [], account: null }; }
  return null;
}
