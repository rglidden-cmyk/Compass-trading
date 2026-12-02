// Accounting screens from SEC XBRL annual figures (directive v3 §11.3). Pure; no network.
// These are screening statistics, not findings: a high Beneish M or a low Altman Z says "look closer", never
// "fraud" or "bankrupt". Every result lists its inputs so the user can check them against the filing.
//
// Altman Z'' (Altman 2000, for non-manufacturers and private firms; uses book equity, so it needs no market price):
//   Z'' = 6.56·(working capital / total assets) + 3.26·(retained earnings / total assets)
//       + 6.72·(EBIT / total assets) + 1.05·(book equity / total liabilities)
//   Zones: > 2.60 safe, 1.10–2.60 grey, < 1.10 distress. EBIT uses operating income.
// Beneish M-score (Beneish 1999, 8-variable model):
//   M = −4.84 + 0.920·DSRI + 0.528·GMI + 0.404·AQI + 0.892·SGI + 0.115·DEPI − 0.172·SGAI + 4.679·TATA − 0.327·LVGI
//   Above −1.78 is the usual "likely manipulator" cut-off (−2.22 in later work). Not designed for financial firms.

const ok = (...xs) => xs.every((x) => Number.isFinite(x));
const r6 = (x) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);

export function altmanZ2(y) {
  const need = { assetsCurrent: y.assetsCurrent, liabilitiesCurrent: y.liabilitiesCurrent, retainedEarnings: y.retainedEarnings, operatingIncome: y.operatingIncome, equity: y.equity, assets: y.assets, liabilities: y.liabilities };
  const missing = Object.entries(need).filter(([, v]) => !Number.isFinite(v)).map(([k]) => k);
  if (missing.length || !(y.assets > 0) || !(y.liabilities > 0)) return { available: false, missing };
  const x1 = (y.assetsCurrent - y.liabilitiesCurrent) / y.assets, x2 = y.retainedEarnings / y.assets, x3 = y.operatingIncome / y.assets, x4 = y.equity / y.liabilities;
  const z = 6.56 * x1 + 3.26 * x2 + 6.72 * x3 + 1.05 * x4;
  return { available: true, z: r6(z), zone: z > 2.6 ? 'safe' : z >= 1.1 ? 'grey' : 'distress', components: { workingCapitalToAssets: r6(x1), retainedEarningsToAssets: r6(x2), ebitToAssets: r6(x3), equityToLiabilities: r6(x4) } };
}

export function beneishM(cur, prev) {
  const fields = ['revenue', 'receivables', 'costOfRevenue', 'assetsCurrent', 'ppe', 'assets', 'depreciation', 'sga', 'liabilitiesCurrent', 'netIncome', 'opCashFlow'];
  const missing = [...new Set([...fields.filter((k) => !Number.isFinite(cur?.[k])).map((k) => `${k} (FY${cur?.year})`), ...fields.filter((k) => k !== 'netIncome' && k !== 'opCashFlow' && !Number.isFinite(prev?.[k])).map((k) => `${k} (FY${prev?.year})`)])];
  if (missing.length) return { available: false, missing };
  const ltd = (y) => (Number.isFinite(y.longTermDebt) ? y.longTermDebt : 0);
  const gm = (y) => (y.revenue - y.costOfRevenue) / y.revenue;
  const aq = (y) => 1 - (y.assetsCurrent + y.ppe) / y.assets;
  const dep = (y) => y.depreciation / (y.depreciation + y.ppe);
  const v = {
    DSRI: (cur.receivables / cur.revenue) / (prev.receivables / prev.revenue),
    GMI: gm(prev) / gm(cur),
    AQI: aq(cur) / aq(prev),
    SGI: cur.revenue / prev.revenue,
    DEPI: dep(prev) / dep(cur),
    SGAI: (cur.sga / cur.revenue) / (prev.sga / prev.revenue),
    LVGI: ((cur.liabilitiesCurrent + ltd(cur)) / cur.assets) / ((prev.liabilitiesCurrent + ltd(prev)) / prev.assets),
    TATA: (cur.netIncome - cur.opCashFlow) / cur.assets,
  };
  if (!Object.values(v).every(Number.isFinite)) return { available: false, missing: ['a ratio had a zero denominator'] };
  const m = -4.84 + 0.92 * v.DSRI + 0.528 * v.GMI + 0.404 * v.AQI + 0.892 * v.SGI + 0.115 * v.DEPI - 0.172 * v.SGAI + 4.679 * v.TATA - 0.327 * v.LVGI;
  return { available: true, m: r6(m), flag: m > -1.78 ? 'above -1.78 (look closer)' : m > -2.22 ? 'between -2.22 and -1.78 (borderline)' : 'below -2.22 (no flag)', components: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r6(x)])), longTermDebtAssumedZero: !Number.isFinite(cur.longTermDebt) || !Number.isFinite(prev.longTermDebt) };
}

/** Screens for the latest fiscal year (years sorted newest first, as api/fundamentals returns them). */
export function accountingScreens(years = []) {
  const ys = (years || []).filter((y) => Number.isFinite(y?.year));
  const cur = ys[0], prev = ys.find((y) => y.year === cur?.year - 1);
  if (!cur) return null;
  return {
    year: cur.year, filed: cur.filed ?? null,
    altman: altmanZ2(cur),
    beneish: prev ? beneishM(cur, prev) : { available: false, missing: [`FY${cur.year - 1} figures`] },
    cashConversion: ok(cur.opCashFlow, cur.netIncome) && cur.netIncome !== 0 ? r6(cur.opCashFlow / cur.netIncome) : null,
    receivablesVsRevenueGrowth: prev && ok(cur.receivables, prev.receivables, cur.revenue, prev.revenue) && prev.receivables > 0 && prev.revenue > 0
      ? { receivables: r6(cur.receivables / prev.receivables - 1), revenue: r6(cur.revenue / prev.revenue - 1) } : null,
    note: 'Screening statistics from reported XBRL figures. A flag means "read the filing more closely", not evidence of wrongdoing or distress. Beneish and Altman models are not designed for banks and insurers.',
  };
}
