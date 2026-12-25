// Reads the files trading platforms and spreadsheets save when they don't save text: Excel workbooks (.xlsx) and reports
// saved as web pages (.htm). It turns them into rows of plain cells; ui/tidy.js decides what the rows mean. Nothing in the
// file runs: a workbook is unzipped and its XML scanned, and a web page is never put into the document.
const MAX_BYTES = 80e6; // unpacked, over all the parts read: a small file can unpack to something enormous

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const code = (n) => (n > 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : '');
const unescape = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => (h ? code(parseInt(h, 16)) : d ? code(+d) : ENT[n.toLowerCase()] ?? m));
const attr = (s, k) => { const m = s.match(new RegExp(`(?:^|\\s)${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? unescape(m[1] ?? m[2] ?? m[3]) : null; };

/** The tables of a web page, joined into one list of rows. A cell that spans columns is followed by empty ones. */
export function htmlRows(html) {
  const text = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ''), rows = [];
  for (const [, row] of text.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr\s*>|<tr\b|<\/table\s*>|$)/gi)) {
    const cells = [];
    for (const [, a, c] of row.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]\s*>|<t[dh]\b|$)/gi)) {
      // MetaTrader leaves out some columns with a hidden cell. It is not one of the columns people see.
      if (/class\s*=\s*["']?[^"'>]*\bhidden\b/i.test(a)) continue;
      cells.push(unescape(c.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim());
      for (let k = Math.min(100, Number(attr(a, 'colspan')) || 1); k > 1; k--) cells.push('');
    }
    if (cells.some(Boolean)) rows.push(cells);
  }
  return rows;
}

/** The parts of a ZIP file, by name: { name: () => Promise<string> }. Null when it is damaged or not a ZIP. */
function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = new Map(); let left = MAX_BYTES, end = -1;
  for (let i = b.length - 22; i >= 0 && i > b.length - 65558; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  let at = v.getUint32(end + 16, true);
  for (let k = v.getUint16(end + 10, true); k > 0; k--) {
    if (at + 46 > b.length || v.getUint32(at, true) !== 0x02014b50) return null;
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), start = v.getUint32(at + 42, true);
    parts.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)), async () => {
      const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), raw = b.subarray(from, from + size);
      if (how !== 0 && how !== 8) throw new Error('packed in a way this can’t read');
      const read = (how ? new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([raw]).stream()).getReader(), text = new TextDecoder(); let out = '';
      for (;;) {
        const { done, value } = await read.read(); if (done) return out + text.decode();
        if ((left -= value.length) < 0) { read.cancel(); throw new Error('too large'); }
        out += text.decode(value, { stream: true });
      }
    });
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return parts;
}

const tags = (xml, name) => xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g'));
const plain = (xml) => [...tags(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map((m) => unescape(m[2] ?? '')).join('');
const colOf = (ref) => { let n = 0; for (const ch of ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? '') n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
/** Excel keeps a date as a number of days and a percent as a fraction; only the cell's format says so. */
function styleKinds(xml) {
  const own = new Map([...tags(xml, 'numFmt')].map((m) => [attr(m[1], 'numFmtId'), attr(m[1], 'formatCode') || '']));
  return [...tags([...tags(xml, 'cellXfs')][0]?.[2] ?? '', 'xf')].map((m) => {
    const id = attr(m[1], 'numFmtId') || '0', f = (own.get(id) ?? '').replace(/"[^"]*"|\\.|\[(?![hms]+\])[^\]]*\]/gi, '');
    if (own.has(id)) return /%/.test(f) ? 'percent' : /[yd]|m{3}/i.test(f) ? 'date' : null;
    return id === '9' || id === '10' ? 'percent' : (+id >= 14 && +id <= 17) || id === '22' ? 'date' : null;
  });
}
/** The sheets of an .xlsx workbook, each a list of rows. Null when the ZIP file is not a workbook. */
export async function workbookSheets(bytes) {
  const parts = unzip(bytes); if (!parts?.has('xl/workbook.xml')) return null;
  const get = async (name) => (parts.has(name) ? parts.get(name)() : '');
  const book = await get('xl/workbook.xml'), kinds = styleKinds(await get('xl/styles.xml')), shared = [...tags(await get('xl/sharedStrings.xml'), 'si')].map((m) => plain(m[2] ?? ''));
  const epoch = /<(?:\w+:)?workbookPr\b[^>]*date1904\s*=\s*"(1|true)"/i.test(book) ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const when = (n) => new Date(epoch + Math.round(n * 1440) * 6e4).toISOString().slice(0, 16).replace('T', ' ').replace(' 00:00', '');
  const names = [...parts.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)), sheets = [];
  for (const name of names) {
    const rows = [];
    for (const [, , body = ''] of tags(await get(name), 'row')) {
      const cells = []; let j = -1;
      for (const [, a, c = ''] of tags(body, 'c')) {
        const ref = attr(a, 'r'), t = attr(a, 't'), raw = unescape([...tags(c, 'v')][0]?.[2] ?? '');
        j = ref ? colOf(ref) : j + 1; if (j < 0 || j > 999) break;
        while (cells.length < j) cells.push('');
        const kind = t && t !== 'n' ? null : kinds[+(attr(a, 's') || 0)], n = Number(raw);
        cells[j] = t === 's' ? shared[+raw] ?? '' : t === 'inlineStr' ? plain(c) : raw === '' ? '' : kind === 'date' && n > 0 && n < 1e6 ? when(n) : kind === 'percent' ? `${Number((n * 100).toPrecision(12))}%` : raw.trim();
      }
      if (cells.some((x) => x !== '')) rows.push(cells);
    }
    if (rows.length) sheets.push(rows);
  }
  return sheets;
}
