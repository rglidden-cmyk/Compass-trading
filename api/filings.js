// GET /api/filings?symbol=AAPL -> recent SEC filings (annual, quarterly and current reports, proxy) and
// insider filings (Form 4) from SEC EDGAR's free submissions feed. No key; needs SEC_USER_AGENT for best results.
import { cleanSymbol, send } from './_lib.js';
import { lookupCik } from './fundamentals.js';

const UA = () => process.env.SEC_USER_AGENT || 'Compass Beta (set SEC_USER_AGENT to your name and email)';

const KEY_FORMS = {
  '10-K': 'Annual report', '10-Q': 'Quarterly report', '8-K': 'Current report (a material event)',
  '20-F': 'Annual report (foreign company)', '6-K': 'Current report (foreign company)', 'DEF 14A': 'Proxy statement (shareholder vote)',
  'S-1': 'Registration (new shares)', '10-K/A': 'Annual report, amended', '10-Q/A': 'Quarterly report, amended',
};

/** Pure: turn an EDGAR submissions document into the filings Compass shows. `today` is 'YYYY-MM-DD'. */
import { guarded } from '../ingestion/providers.js';
import { fromSecSubmission } from '../graph.js';
export function extractFilings(sub, today, limit = 8) {
  const r = sub?.filings?.recent || {};
  const n = (r.form || []).length;
  const cikInt = String(Number(sub?.cik || 0));
  const url = (i) => `https://www.sec.gov/Archives/edgar/data/${cikInt}/${String(r.accessionNumber[i]).replace(/-/g, '')}/${r.primaryDocument[i]}`;
  const since = new Date(Date.parse(today + 'T00:00:00Z') - 90 * 86400000).toISOString().slice(0, 10);
  const filings = [];
  const insider = [];
  for (let i = 0; i < n; i++) {
    const form = r.form[i];
    const date = r.filingDate[i];
    if (KEY_FORMS[form] && filings.length < limit) {
      filings.push({ form, date, period: r.reportDate?.[i] || null, what: KEY_FORMS[form], items: form === '8-K' ? (r.items?.[i] || '') : '', url: url(i) });
    }
    if ((form === '4' || form === '4/A') && date >= since) insider.push({ date, url: url(i) });
  }
  return { filings, insider: { last90Days: insider.length, recent: insider.slice(0, 5) } };
}

export default async function handler(req, res) {
  const symbol = cleanSymbol(new URL(req.url, 'http://local').searchParams.get('symbol'));
  if (!symbol) return send(res, 400, { error: 'Bad symbol' });
  try {
    const hit = await lookupCik(symbol);
    if (!hit) return send(res, 404, { error: 'No SEC filings for this symbol.' }, 3600);
    const cik = String(hit.cik).padStart(10, '0');
    const r = await guarded('sec', async () => { const x = await fetch(`https://data.sec.gov/submissions/CIK${cik}.json`, { headers: { 'User-Agent': UA(), accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); if (!x.ok && x.status >= 500) throw new Error(`SEC ${x.status}`); return x; });
    if (!r.ok) throw new Error(`SEC ${r.status}`);
    const sub = await r.json();
    const out = extractFilings(sub, new Date().toISOString().slice(0, 10));
    return send(res, 200, { symbol, name: hit.name, ...out, graph: fromSecSubmission(sub).toJSON(), source: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=&dateb=&owner=include&count=40` }, 21600);
  } catch (err) {
    return send(res, 502, { error: 'SEC data unavailable', detail: String(err.message || err) });
  }
}
