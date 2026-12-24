// Turns pasted cells or a file's text into the plain table the checker reads: ISO dates (oldest first), a header row and
// decimal points. It only changes how a value is written, never what it says, and lists every change in `notes`, which
// the page shows. Where the text can't settle the meaning, it says what is missing instead of guessing.
import { isTradeLog } from '../validate.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);

function split(line, delim) {
  if (delim === ' ') return line.trim().split(/\s+/);
  const out = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur);
  return out.map((x) => x.trim());
}
const NUMERIC_DATE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?=$|[\sT])/;
/** How a column writes its dates: whether 03/04 is 3 April is decided by the whole column, not cell by cell. */
function dateReader(cells) {
  const parts = cells.map((c) => c.match(NUMERIC_DATE)).filter(Boolean);
  // With no day above 12 to go by: dots mean day first (as in Germany); slashes and dashes are read month first.
  const dayFirst = parts.some((m) => +m[1] > 12) || (!parts.some((m) => +m[3] > 12) && parts.length > 0 && parts.every((m) => m[2] === '.'));
  const unsure = parts.length > 0 && !parts.some((m) => +m[1] > 12 || +m[3] > 12);
  const read = (c) => {
    let m = c.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return iso(m[1], +m[2], +m[3]);
    m = c.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return iso(m[1], +m[2], +m[3]);
    m = c.match(NUMERIC_DATE); if (m) return dayFirst ? iso(m[4], +m[3], +m[1]) : iso(m[4], +m[1], +m[3]);
    m = c.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*\.?,?[\s-](\d{4})/i); if (m) return iso(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    m = c.match(/^([a-z]{3})[a-z]*\.?\s(\d{1,2}),?\s(\d{4})/i); if (m) return iso(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    return null;
  };
  return { read, dayFirst, unsure, numeric: parts.length > 0 };
}
/** Read a column of numbers: "1.234,5", "$1,234.50", "(0.4)", "−0.5 %". Returns plain numbers as text. */
function numberReader(cells) {
  const bare = cells.map((c) => c.replace(/[$€£%\s\u00a0\u202f]/g, '').replace(/[−–]/g, '-').replace(/^\((.*)\)$/, '-$1'));
  const pct = cells.filter((c) => /%$/.test(c)).length > cells.length / 2;
  // A comma is a decimal comma when some cell can't be read with it as a thousands mark (0,5 or 1.234,5).
  const decimal = bare.some((c) => /^-?[\d.]*,\d+$/.test(c) && !/^-?[1-9]\d{0,2}(,\d{3})+$/.test(c)) || (pct && bare.some((c) => c.includes(',')) && !bare.some((c) => c.includes('.')));
  const plain = bare.map((c) => (decimal ? c.replace(/\./g, '').replace(',', '.') : c.replace(/,(?=\d{3}(\D|$))/g, '')));
  return { plain, pct, decimal, isNumber: plain.filter((c) => c !== '' && Number.isFinite(Number(c))).length >= plain.length / 2 };
}

/** { csv, notes } when the text can be read, or { error: { what, how } }. `percent` says that 0.5 means 0.5%. */
export function tidy(text, { percent = false } = {}) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (!lines.length) return { error: { what: 'There is nothing to read yet.', how: 'Copy a date column and a returns column, then paste them.' } };
  const has = (d) => lines[0].includes(d), delim = has('\t') ? '\t' : has(';') ? ';' : has(',') && !/^\d{1,2}[./]\d{1,2}[./]\d{4}\s+-?\d+,\d+\s*%?$/.test(lines[0]) ? ',' : ' ';
  let rows = lines.map((l) => split(l, delim));
  const notes = [], q = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  // A trade log keeps its rows and columns. Only its dates are rewritten, where they put the day first.
  if (isTradeLog(text)) {
    const [head, ...body] = rows; let turned = false;
    head.forEach((_, j) => {
      const cells = body.map((r) => r[j] ?? ''), d = dateReader(cells);
      if (!d.numeric || !d.dayFirst) return;
      body.forEach((r) => { const to = d.read(r[j] ?? ''); if (to) r[j] = r[j].replace(NUMERIC_DATE, to); }); turned = true;
    });
    return turned ? { csv: [head, ...body].map((r) => r.map(q).join(',')).join('\n'), notes: ['Dates were read with the day first.'] } : { csv: text, notes };
  }
  if (rows.every((r) => r.length < 2)) return { error: { what: 'Only one column was found.', how: 'Copy the date column together with the returns: the checks need to know when each return happened.' } };
  const first = dateReader(rows.map((r) => r[0]));
  if (first.read(rows[0][0])) {
    if (rows[0].length > 2) return { error: { what: `There are ${rows[0].length} columns and no names.`, how: 'Copy the row of column names too, so that the strategy, its benchmark and other versions are not mixed up.' } };
    rows = [['date', 'strategy'], ...rows]; notes.push('There was no row of column names, so the first column was read as the date and the second as the strategy.');
  }
  const head = [...rows[0]]; let body = rows.slice(1);
  const d = dateReader(body.map((r) => r[0])), dates = body.map((r) => d.read(r[0]));
  if (d.numeric && d.dayFirst) notes.push('Dates were read with the day first.');
  else if (d.unsure) notes.push('Dates like 03/04 were read with the month first. If yours put the day first, write them as 2024-04-03.');
  else if (dates.some((x, i) => x && !/^\d/.test(body[i][0]))) notes.push('Dates written with month names were read.');
  body = body.map((r, i) => [dates[i] || r[0], ...r.slice(1)]);
  for (let j = 1; j < head.length; j++) {
    const c = numberReader(body.map((r) => r[j] ?? '')); if (!c.isNumber) continue;
    const named = /%|pct|percent/i.test(head[j]);
    if (c.decimal) notes.push(`“${head[j]}” uses decimal commas.`);
    if (c.pct && !named) notes.push(`“${head[j]}” was read as percents.`);
    if ((c.pct || percent) && !named) head[j] += ' %';
    body.forEach((r, i) => { r[j] = c.plain[i]; });
  }
  if (body.length > 1 && dates.every(Boolean) && dates.every((x, i) => !i || x < dates[i - 1])) { body.reverse(); notes.push('The newest row came first, so the order was turned around.'); }
  return { csv: [head, ...body].map((r) => r.map((c) => c.replace(/[,\n]/g, ' ')).join(',')).join('\n'), notes };
}
