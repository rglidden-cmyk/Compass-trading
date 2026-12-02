// Knowledge graph seed (directive v3 §7). Pure. Built only from what companies report to the SEC (the EDGAR
// submissions file), so every relationship has a primary source; nothing is inferred by a language model.
// Nodes: company, security, industry (SIC), region, filing, former name. Edges carry provenance:
// { source URL, evidence (the field it came from), observedAt, validFrom/validTo when the source gives them,
// confidence, verification }.

export class Graph {
  constructor() { this.nodes = new Map(); this.edges = new Map(); }
  addNode(id, type, props = {}) {
    const cur = this.nodes.get(id);
    this.nodes.set(id, cur ? { ...cur, props: { ...cur.props, ...props } } : { id, type, props });
    return id;
  }
  addEdge(from, rel, to, provenance) {
    const key = `${from}|${rel}|${to}`;
    if (!this.edges.has(key)) this.edges.set(key, { from, rel, to, provenance });
    return key;
  }
  merge(other) {
    for (const n of other.nodes.values()) this.addNode(n.id, n.type, n.props);
    for (const e of other.edges.values()) this.addEdge(e.from, e.rel, e.to, e.provenance);
    return this;
  }
  out(id, rel) { return [...this.edges.values()].filter((e) => e.from === id && (!rel || e.rel === rel)); }
  in(id, rel) { return [...this.edges.values()].filter((e) => e.to === id && (!rel || e.rel === rel)); }
  node(id) { return this.nodes.get(id) || null; }
  ofType(type) { return [...this.nodes.values()].filter((n) => n.type === type); }
  toJSON() { return { nodes: [...this.nodes.values()], edges: [...this.edges.values()] }; }
  static fromJSON(o) { const g = new Graph(); for (const n of o?.nodes || []) g.addNode(n.id, n.type, n.props); for (const e of o?.edges || []) g.addEdge(e.from, e.rel, e.to, e.provenance); return g; }
}

const VERIFIED = 'reported by the company to the SEC';

/** Graph fragment for one company from an EDGAR submissions JSON object. */
export function fromSecSubmission(sub, fetchedAt = new Date().toISOString()) {
  const g = new Graph();
  if (!sub?.cik) return g;
  const cik = String(Number(sub.cik)).padStart(10, '0');
  const src = `https://data.sec.gov/submissions/CIK${cik}.json`;
  const prov = (evidence, extra = {}) => ({ source: src, evidence, observedAt: fetchedAt, confidence: 1, verification: VERIFIED, ...extra });
  const co = g.addNode(`company:${cik}`, 'company', { name: sub.name, cik, entityType: sub.entityType ?? null, fiscalYearEnd: sub.fiscalYearEnd ?? null, category: sub.category ?? null });
  (sub.tickers || []).forEach((t, i) => {
    const ex = sub.exchanges?.[i] || null;
    const sec = g.addNode(`security:${t}`, 'security', { ticker: t, exchange: ex });
    g.addEdge(sec, 'issued_by', co, prov(`tickers[${i}]${ex ? `, exchanges[${i}]` : ''}`));
  });
  if (sub.sic) {
    const ind = g.addNode(`industry:sic-${sub.sic}`, 'industry', { sic: String(sub.sic), name: sub.sicDescription || null, scheme: 'SEC SIC code' });
    g.addEdge(co, 'in_industry', ind, prov('sic, sicDescription'));
  }
  const biz = sub.addresses?.business;
  if (biz?.stateOrCountry) {
    const reg = g.addNode(`region:${biz.stateOrCountry}`, 'region', { code: biz.stateOrCountry, description: biz.stateOrCountryDescription || null });
    g.addEdge(co, 'headquartered_in', reg, prov('addresses.business.stateOrCountry', { city: biz.city || null }));
  }
  if (sub.stateOfIncorporation) {
    const inc = g.addNode(`region:${sub.stateOfIncorporation}`, 'region', { code: sub.stateOfIncorporation, description: sub.stateOfIncorporationDescription || null });
    g.addEdge(co, 'incorporated_in', inc, prov('stateOfIncorporation'));
  }
  (sub.formerNames || []).forEach((f, i) => {
    if (!f?.name) return;
    const fn = g.addNode(`name:${f.name}`, 'former_name', { name: f.name });
    g.addEdge(co, 'formerly_named', fn, prov(`formerNames[${i}]`, { validFrom: f.from?.slice(0, 10) ?? null, validTo: f.to?.slice(0, 10) ?? null }));
  });
  const r = sub.filings?.recent || {};
  const n = Math.min((r.form || []).length, 400);
  let kept = 0;
  for (let i = 0; i < n && kept < 12; i++) {
    if (!['10-K', '10-Q', '8-K', '20-F', 'DEF 14A'].includes(r.form[i])) continue;
    const id = g.addNode(`filing:${r.accessionNumber[i]}`, 'filing', { form: r.form[i], filed: r.filingDate[i], period: r.reportDate?.[i] || null,
      url: `https://www.sec.gov/Archives/edgar/data/${Number(sub.cik)}/${String(r.accessionNumber[i]).replace(/-/g, '')}/${r.primaryDocument[i]}` });
    g.addEdge(co, 'filed', id, prov(`filings.recent[${i}]`, { validFrom: r.filingDate[i] }));
    kept++;
  }
  return g;
}

/** Companies in the graph connected to `companyId` through a shared industry or region, with the evidence. */
export function related(g, companyId, via = 'industry') {
  const rel = via === 'industry' ? 'in_industry' : 'headquartered_in';
  const out = [];
  for (const e of g.out(companyId, rel)) {
    for (const back of g.in(e.to, rel)) {
      if (back.from === companyId) continue;
      out.push({ company: g.node(back.from), via: g.node(e.to), evidence: [e.provenance, back.provenance] });
    }
  }
  return out;
}

/** Everything known about one company: tickers, industry, regions, former names, recent filings, each with provenance. */
export function profile(g, companyId) {
  const c = g.node(companyId);
  if (!c) return null;
  const pick = (rel) => g.out(companyId, rel).map((e) => ({ node: g.node(e.to), provenance: e.provenance }));
  return {
    company: c,
    securities: g.in(companyId, 'issued_by').map((e) => ({ node: g.node(e.from), provenance: e.provenance })),
    industry: pick('in_industry'), headquarters: pick('headquartered_in'), incorporation: pick('incorporated_in'),
    formerNames: pick('formerly_named'), filings: pick('filed'),
  };
}
