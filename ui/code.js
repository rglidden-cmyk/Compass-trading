// Tables as code writes them: the ways pandas and charting tools save JSON, and a table printed on the screen and copied. Each
// becomes plain CSV, to be read like any other file. Nothing is guessed: a shape that is not certain gives null.

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), scalar = (v) => v == null || typeof v !== 'object';
const DATED = /^(date|time|datetime|timestamp|day|index|period|month|t|x)$/i, DAY = /^\d{4}-\d\d(-\d\d|$)/;
const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** closeTime and close_time are both “close time”. */
const words = (h) => String(h).replace(/([a-z])([A-Z])/g, '$1 $2');
/** Milliseconds since 1970, which is how JSON often holds a date. No list of results is numbered in the hundreds of billions. */
const isMs = (list) => list.every((x) => /^-?\d{1,14}$/.test(String(x))) && list.map((x) => Math.abs(x)).sort((a, b) => a - b)[list.length >> 1] >= 1e11;
const stamp = (ms) => { const s = new Date(+ms).toISOString(); return s.endsWith('T00:00:00.000Z') ? s.slice(0, 10) : s.slice(0, 19).replace('T', ' '); };

function csv(head, rows) {
  if (rows.length < 2 || rows.some((r) => r.length !== head.length || !r.every(scalar))) return null;
  head.forEach((h, j) => { if (DATED.test(h) && isMs(rows.map((r) => r[j] ?? ''))) rows.forEach((r) => { r[j] = stamp(r[j]); }); });
  return { text: [head.map(words), ...rows].map((r) => r.map(cell).join(',')).join('\n') };
}
/** The labels of the rows: dates to keep, or 0, 1, 2, … which say nothing. */
const counts = (keys) => keys.every((k, i) => String(k) === String(i));
const dates = (keys) => keys.length > 1 && (keys.every((k) => DAY.test(k)) || isMs(keys));
const labelled = (keys, head, rows) => (counts(keys) ? csv(head, rows) : dates(keys) ? csv(['date', ...head], rows.map((r, i) => [keys[i], ...r])) : null);

/** Freqtrade’s result: { strategy: { name: { trades, starting_balance } } }. Its profits are after fees. */
function fromFreqtrade(v) {
  const runs = Object.values(v.strategy).filter((s) => isObj(s) && Array.isArray(s.trades)); if (!runs.length) return null;
  if (runs.length > 1) return { error: { what: `This Freqtrade result holds ${runs.length} strategies.`, how: 'Run the backtest for one strategy at a time, and choose that file.' } };
  const { trades, starting_balance: start } = runs[0], when = (d) => String(d ?? '').slice(0, 19).replace('T', ' ');
  const got = trades.length > 1 && trades.every((t) => isObj(t) && t.close_date && Number.isFinite(t.profit_abs)) && csv(['Symbol', 'Side', 'Entry time', 'Exit time', 'Profit'], trades.map((t) => [t.pair ?? '', t.is_short ? 'short' : 'long', when(t.open_date), when(t.close_date), t.profit_abs]));
  return got ? { ...got, ...(start > 0 ? { account: start, notes: [`The starting balance of ${start.toLocaleString('en-US')} comes from the file.`] } : {}) } : null;
}
function fromJson(v, deep = false) {
  if (Array.isArray(v)) {
    if (v.length < 2) return null;
    if (v.every((x) => typeof x === 'number')) return { text: v.join('\n') };
    if (v.every(isObj)) { const head = [...new Set(v.flatMap(Object.keys))]; return csv(head, v.map((o) => head.map((h) => o[h]))); }
    return v.every((x) => Array.isArray(x) && x.length === 2 && scalar(x[1])) && dates(v.map((x) => x[0])) ? csv(['date', 'return'], v.map((x) => [...x])) : null;
  }
  if (!isObj(v)) return null;
  if (isObj(v.strategy)) { const f = fromFreqtrade(v); if (f) return f; }
  const keys = Object.keys(v), vals = Object.values(v);
  // { columns, index, data } and { name, index, data }: pandas’ “split”.
  if (Array.isArray(v.data) && Array.isArray(v.index) && v.index.length === v.data.length) {
    return Array.isArray(v.columns) ? (v.data.every(Array.isArray) ? labelled(v.index, v.columns.map(String), v.data.map((r) => [...r])) : null) : labelled(v.index, [String(v.name ?? 'return')], v.data.map((x) => [x]));
  }
  if (dates(keys)) {
    if (vals.every(scalar)) return csv(['date', 'return'], keys.map((k, i) => [k, vals[i]]));
    if (vals.every(isObj)) { const head = [...new Set(vals.flatMap(Object.keys))]; return csv(['date', ...head], vals.map((o, i) => [keys[i], ...head.map((h) => o[h])])); }
    return null;
  }
  // A column at a time, each with the same row labels.
  if (keys.length && vals.every(isObj)) {
    const rows = Object.keys(vals[0]); if (rows.length < 2 || !vals.every((o) => Object.keys(o).length === rows.length && rows.every((k) => k in o))) return null;
    return labelled(rows, keys, rows.map((k) => vals.map((o) => o[k])));
  }
  // Lists side by side, perhaps with a name or a setting next to them.
  const lists = keys.filter((k) => Array.isArray(v[k])), others = keys.filter((k) => !lists.includes(k) && k !== 'schema');
  if (!lists.length || !others.every((k) => scalar(v[k]))) return null;
  if (lists.every((k) => v[k].every(scalar) && v[k].length === v[lists[0]].length)) return csv(lists.map((k) => k.replace(/^(date|time|timestamp)s$/i, '$1')), v[lists[0]].map((_, i) => lists.map((k) => v[k][i])));
  return !deep && lists.length === 1 ? fromJson(v[lists[0]], true) : null;
}

const PRINTED = /^(?:(\d+)\s+)?(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d(?::\d\d)?)(?:\.\d+)?(?:[+-]\d\d:?\d\d)?)?\s+(\S.*)$/;
const FOOT = /^((Freq|Name|Length):.*)?\bdtype: ?\w+$|^\[\d+ rows x \d+ columns\]$/, GAP = /^(\.{2,}\s*)+$/;
export const CUT = { what: 'Some rows or columns are missing from this printed table: Python shortens long ones.', how: 'Save the whole table as a file, for example with to_csv(\'returns.csv\'), and choose that file.' };

/** A table or a column that pandas printed: names above, a line under them for the dates’ own name, and its size or type below. */
function fromPrint(text) {
  const all = text.split(/\r?\n/).filter((l) => l.trim()), foot = all.filter((l) => FOOT.test(l.trim())), lines = all.filter((l) => !FOOT.test(l.trim()));
  const at = lines.findIndex((l) => PRINTED.test(l.trim())); if (at < 0 || at > 2) return null;
  const top = lines.slice(0, at), body = lines.slice(at), rows = body.filter((l) => !GAP.test(l.trim())).map((l) => l.trim().match(PRINTED));
  if (rows.length < 2 || rows.some((m) => !m || /[,;\t|]/.test(m[0])) || (!foot.length && !top.length)) return null;
  const numbered = rows.every((m) => m[1] != null), cells = rows.map((m) => m[4].split(/\s+/)), k = cells[0].length;
  if (cells.some((c) => c.length !== k)) return null;
  const series = foot.map((l) => l.trim().match(/(?:^|, |\b)Name: (.*?), (?:Length: \d+, )?dtype/)?.[1]).find(Boolean), want = k + (numbered ? 1 : 0);
  const split = (l) => { const t = l.trim(), a = t.split(/\s+/), b = t.split(/\s{2,}/); return a.length === want ? a : b.length === want ? b : want === 1 ? [t] : null; };
  // One line above a single column is its name when it is set in from the edge, and the dates’ own name when it is not.
  let head = top.length === 2 || (top.length && (want > 1 || /^\s/.test(top[0]))) ? split(top[0]) : null;
  if (numbered && head) head = head.slice(1);
  if (!head && k === 1 && (foot.length || top.length) && !numbered && (top.length === 0 || /^\S+$/.test(top[0].trim()))) head = [series || 'return'];
  if (!head) return null;
  // The size it prints counts every row, also the ones left out.
  const size = foot.map((l) => +(l.match(/Length: (\d+)|\[(\d+) rows/)?.slice(1).find(Boolean) ?? 0)).find(Boolean) ?? rows.length;
  if (body.length !== rows.length || size > rows.length || top.some((l) => /(^|\s)\.{3}(\s|$)/.test(l))) return { error: CUT };
  const times = new Set(rows.map((m) => m[3])).size > 1;
  return csv(['date', ...head], rows.map((m, i) => [times ? `${m[2]} ${m[3] ?? '00:00:00'}` : m[2], ...cells[i]]));
}

/** { text } with the table as CSV, { error } when rows are missing from it, or null when this is neither JSON nor a printed table. */
export function fromCode(raw) {
  const text = String(raw).replace(/^\uFEFF/, '');
  if (!/^\s*[[{]/.test(text)) return fromPrint(text);
  let v; try { v = JSON.parse(text); } catch { // or one record on each line
    try { v = text.trim().split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { return null; }
  }
  return fromJson(v);
}
