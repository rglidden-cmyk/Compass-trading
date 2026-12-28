// Reads the files trading platforms and spreadsheets save when they don't save text: Excel workbooks (.xlsx), OpenDocument
// ones from LibreOffice and Google Sheets (.ods), and reports saved as web pages (.htm). It turns them into rows of plain cells; ui/tidy.js decides what the rows mean. Nothing in the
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

/** Everything a stream gives, as bytes, and no more than `room.left` of them. */
async function all(stream, room) {
  const read = stream.getReader(), got = []; let n = 0;
  for (;;) {
    const { done, value } = await read.read(); if (done) break;
    if ((room.left -= value.length) < 0) { read.cancel(); throw new Error('large'); }
    got.push(value); n += value.length;
  }
  const out = new Uint8Array(n); let at = 0; for (const x of got) { out.set(x, at); at += x.length; }
  return out;
}
/** The parts of a ZIP file, by name: { name: () => Promise<Uint8Array> }. Null when it is damaged or not a ZIP. */
function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = new Map(), room = { left: MAX_BYTES }; let end = -1;
  for (let i = b.length - 22; i >= 0 && i > b.length - 65558; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  let at = v.getUint32(end + 16, true);
  for (let k = v.getUint16(end + 10, true); k > 0; k--) {
    if (at + 46 > b.length || v.getUint32(at, true) !== 0x02014b50) return null;
    const locked = v.getUint16(at + 8, true) & 1, how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), start = v.getUint32(at + 42, true);
    parts.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)), async () => {
      if (locked) throw new Error('locked');
      const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), raw = b.subarray(from, from + size);
      if (how !== 0 && how !== 8) throw new Error('packed in a way this can’t read');
      return all(how ? new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([raw]).stream(), room);
    });
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return parts;
}

const READS = /\.(csv|tsv|txt|xlsx|ods|html?|json|jsonl|ndjson)$/i;
/**
 * The files inside a ZIP or gzip file that could hold results: { files: [{ name, bytes }] }. { error } says why there are none:
 * 'locked', 'large', 'damaged' or 'empty'. Null when it is not packed, or is a workbook, which is a ZIP file of its own kind.
 */
export async function unpack(b, name = '') {
  if (b[0] === 0x1F && b[1] === 0x8B) {
    let bytes; try { bytes = await all(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')), { left: MAX_BYTES }); } catch (e) { return { error: e.message === 'large' ? 'large' : 'damaged' }; }
    return new TextDecoder().decode(bytes.subarray(257, 262)) === 'ustar' ? { error: 'tar' } : { files: [{ name: name.replace(/\.gz$/i, ''), bytes }] };
  }
  const parts = b[0] === 0x50 && b[1] === 0x4B ? unzip(b) : null; if (!parts || parts.has('[Content_Types].xml') || parts.has('xl/workbook.xml') || parts.has('mimetype') || parts.has('Index/Document.iwa')) return null;
  // Not the notes a Mac adds, hidden files, or the words and settings that come with results.
  const names = [...parts.keys()].filter((n) => READS.test(n) && !/(^|\/)(__MACOSX\/|\.)|(^|\/)(read ?me|licen[cs]e)[^/]*$|[._-](config|meta)\.json$/i.test(n)), files = [], last = (n) => n.split('/').pop();
  for (const n of names) {
    try { files.push({ name: names.filter((x) => last(x) === last(n)).length > 1 ? n.replaceAll('/', ' ') : last(n), bytes: await parts.get(n)() }); } catch (e) { return { error: /^(locked|large)$/.test(e.message) ? e.message : 'damaged' }; }
  }
  return files.length ? { files } : { error: 'empty' };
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
/** The words of an OpenDocument cell: its paragraphs, without the note someone may have pinned to it. */
const words = (xml) => [...xml.replace(/<office:annotation\b[\s\S]*?<\/office:annotation>/g, '').matchAll(/<text:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:p>)/g)]
  .map((m) => unescape((m[1] ?? '').replace(/<text:(s|tab|line-break)\b[^>]*>/g, ' ').replace(/<[^>]*>/g, ''))).join(' ').trim();
/** The sheets of an OpenDocument workbook. A run of equal cells or rows is written once, with a count: a whole empty sheet is one cell. */
function openSheets(xml) {
  const sheets = [], many = (a, k) => Math.max(1, Number(attr(a, `table:number-${k}-repeated`)) || 1);
  for (const [, table] of xml.matchAll(/<table:table(?=[\s>])[^>]*>([\s\S]*?)<\/table:table>/g)) {
    const rows = [];
    for (const [, ra, body] of table.matchAll(/<table:table-row(?=[\s>])([^>]*[^/>]|)>([\s\S]*?)<\/table:table-row>/g)) {
      const cells = []; let j = 0;
      for (const [, a, c = ''] of body.matchAll(/<table:(?:covered-)?table-cell(?=[\s/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
        const type = attr(a, 'office:value-type'), v = attr(a, 'office:value'), n = Number(v), k = many(a, 'columns');
        const x = type === 'date' ? (attr(a, 'office:date-value') ?? '').slice(0, 16).replace('T', ' ').replace(' 00:00', '')
          : type === 'percentage' && v ? `${Number((n * 100).toPrecision(12))}%` : (type === 'float' || type === 'currency') && v ? v.trim() : words(c) || attr(a, 'office:string-value') || '';
        if (x !== '') { while (cells.length < Math.min(j, 1000)) cells.push(''); for (let i = 0; i < k && cells.length < 1000; i++) cells.push(x); }
        if ((j += k) > 999) break;
      }
      if (cells.length) for (let k = Math.min(many(ra, 'rows'), 10000); k > 0; k--) rows.push(cells);
    }
    if (rows.length) sheets.push(rows);
  }
  return sheets;
}
/** The sheets of an .xlsx or .ods workbook, each a list of rows. Null when the ZIP file is not a workbook. Throws 'locked' for one with a password. */
export async function workbookSheets(bytes) {
  const parts = unzip(bytes), read = async (n) => new TextDecoder().decode(await parts.get(n)());
  if (parts?.has('content.xml') && parts.has('mimetype') && /opendocument\.spreadsheet/.test(await read('mimetype'))) {
    if (parts.has('META-INF/manifest.xml') && /encryption-data/.test(await read('META-INF/manifest.xml'))) throw new Error('locked');
    return openSheets(await read('content.xml'));
  }
  if (!parts?.has('xl/workbook.xml')) return null;
  const get = async (name) => (parts.has(name) ? new TextDecoder().decode(await parts.get(name)()) : '');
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
