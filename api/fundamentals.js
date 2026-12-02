// GET /api/fundamentals?symbol=AAPL  -> last 5 fiscal years from SEC EDGAR (free, no key).
import { cleanSymbol, send } from './_lib.js';

const UA = () => process.env.SEC_USER_AGENT || 'Compass Beta (set SEC_USER_AGENT to your name and email)';
let tickerMap = null; // cached per warm function instance

import { guarded } from '../ingestion/providers.js';
async function secJson(url, fetchImpl) {
  return guarded('sec', () => secJsonRaw(url, fetchImpl));
}
async function secJsonRaw(url, fetchImpl) {
  const r = await fetchImpl(url, { headers: { 'User-Agent': UA(), accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); // never hang a panel on a slow SEC
  if (!r.ok) throw new Error(`SEC ${r.status}`);
  return r.json();
}

export async function lookupCik(symbol, fetchImpl = fetch) {
  if (!tickerMap) {
    const data = await secJson('https://www.sec.gov/files/company_tickers.json', fetchImpl);
    tickerMap = {};
    for (const row of Object.values(data)) tickerMap[String(row.ticker).toUpperCase()] = { cik: row.cik_str, name: row.title };
  }
  return tickerMap[symbol.replace('.', '-')] || tickerMap[symbol] || null;
}

const CONCEPTS = {
  revenue: { tags: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet'], unit: 'USD', kind: 'duration' },
  netIncome: { tags: ['NetIncomeLoss'], unit: 'USD', kind: 'duration' },
  eps: { tags: ['EarningsPerShareDiluted', 'EarningsPerShareBasic'], unit: 'USD/shares', kind: 'duration' },
  opCashFlow: { tags: ['NetCashProvidedByUsedInOperatingActivities'], unit: 'USD', kind: 'duration' },
  assets: { tags: ['Assets'], unit: 'USD', kind: 'instant' },
  liabilities: { tags: ['Liabilities'], unit: 'USD', kind: 'instant' },
  equity: { tags: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'], unit: 'USD', kind: 'instant' },
  // Inputs for accounting screens (audit.js: Altman Z'', Beneish M). Missing tags simply leave a screen incomplete.
  assetsCurrent: { tags: ['AssetsCurrent'], unit: 'USD', kind: 'instant' },
  liabilitiesCurrent: { tags: ['LiabilitiesCurrent'], unit: 'USD', kind: 'instant' },
  retainedEarnings: { tags: ['RetainedEarningsAccumulatedDeficit'], unit: 'USD', kind: 'instant' },
  operatingIncome: { tags: ['OperatingIncomeLoss'], unit: 'USD', kind: 'duration' },
  receivables: { tags: ['AccountsReceivableNetCurrent'], unit: 'USD', kind: 'instant' },
  costOfRevenue: { tags: ['CostOfRevenue', 'CostOfGoodsAndServicesSold'], unit: 'USD', kind: 'duration' },
  sga: { tags: ['SellingGeneralAndAdministrativeExpense'], unit: 'USD', kind: 'duration' },
  depreciation: { tags: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'Depreciation'], unit: 'USD', kind: 'duration' },
  ppe: { tags: ['PropertyPlantAndEquipmentNet'], unit: 'USD', kind: 'instant' },
  longTermDebt: { tags: ['LongTermDebtNoncurrent', 'LongTermDebt'], unit: 'USD', kind: 'instant' },
};

export function extractAnnual(facts) {
  const gaap = facts?.facts?.['us-gaap'] || {};
  const out = {}, filed = {};
  for (const [key, spec] of Object.entries(CONCEPTS)) {
    const re = spec.kind === 'duration' ? /^CY(\d{4})$/ : /^CY(\d{4})Q4I$/;
    let best = {}, bestFiled = {};
    for (const tag of spec.tags) {
      const rows = gaap[tag]?.units?.[spec.unit] || [];
      const byYear = {}, filedByYear = {};
      for (const row of rows) {
        const m = re.exec(row.frame || '');
        if (m) { byYear[m[1]] = row.val; filedByYear[m[1]] = row.filed || null; }
      }
      const latest = (o) => Math.max(0, ...Object.keys(o).map(Number));
      if (latest(byYear) > latest(best)) { best = byYear; bestFiled = filedByYear; }
    }
    out[key] = best;
    filed[key] = bestFiled;
  }
  const years = [...new Set(Object.values(out).flatMap((o) => Object.keys(o)))]
    .map(Number).sort((a, b) => b - a).slice(0, 5);
  const table = years.map((y) => {
    const row = { year: y };
    for (const key of Object.keys(CONCEPTS)) row[key] = out[key][y] ?? null;
    // When the year's figures became public: the latest filing date among them (point-in-time availability).
    const dates = Object.keys(CONCEPTS).map((k) => filed[k]?.[y]).filter(Boolean).sort();
    row.filed = dates.at(-1) || null;
    return row;
  });
  const sharesRows = facts?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || [];
  const shares = sharesRows.length
    ? [...sharesRows].sort((a, b) => String(b.end).localeCompare(String(a.end)))[0].val
    : null;
  return { years: table, sharesOutstanding: shares };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://local');
  const symbol = cleanSymbol(url.searchParams.get('symbol'));
  if (!symbol) return send(res, 400, { error: 'Bad symbol' });
  try {
    const hit = await lookupCik(symbol);
    if (!hit) return send(res, 404, { error: 'No SEC filings for this symbol (ETFs and non-US companies are not covered).' }, 3600);
    const cik = String(hit.cik).padStart(10, '0');
    const facts = await secJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, fetch);
    return send(res, 200, { symbol, name: hit.name, cik, source: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}`, ...extractAnnual(facts) }, 86400);
  } catch (err) {
    return send(res, 502, { error: 'SEC data unavailable', detail: String(err.message || err) });
  }
}

/**
 * Point-in-time view: only the fiscal years whose figures had been filed by `date` ('YYYY-MM-DD'). Use this for
 * any historical test, so a backtest never "knows" a financial statement before it was published. Note: the SEC
 * frames hold the latest reported value for each year, so a restatement filed later replaces the original figure;
 * the filing date reflects that later filing, which keeps this conservative (no early knowledge).
 */
export function asOf(years, date) {
  return (years || []).filter((r) => r.filed && r.filed <= date);
}
