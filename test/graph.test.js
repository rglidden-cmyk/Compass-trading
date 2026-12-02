import test from 'node:test';
import assert from 'node:assert/strict';
import { Graph, fromSecSubmission, related, profile } from '../graph.js';

const sub = (cik, name, ticker, sic, state, extra = {}) => ({
  cik, name, tickers: [ticker], exchanges: ['Nasdaq'], sic, sicDescription: 'Electronic Computers', entityType: 'operating', fiscalYearEnd: '0928',
  stateOfIncorporation: 'CA', stateOfIncorporationDescription: 'CA', addresses: { business: { city: 'Somewhere', stateOrCountry: state } },
  formerNames: [{ name: `${name} Old`, from: '1994-01-26T00:00:00.000Z', to: '2007-01-04T00:00:00.000Z' }],
  filings: { recent: { form: ['10-K', '4', '8-K'], filingDate: ['2026-11-01', '2026-10-01', '2026-09-01'], reportDate: ['2026-09-27', '', ''], accessionNumber: ['0000320193-26-000001', '0000320193-26-000002', '0000320193-26-000003'], primaryDocument: ['a.htm', 'b.xml', 'c.htm'] } },
  ...extra,
});

test('a submission becomes typed nodes and edges, each with SEC provenance', () => {
  const g = fromSecSubmission(sub('320193', 'Apple Inc.', 'AAPL', '3571', 'CA'), '2026-12-01T00:00:00Z');
  const p = profile(g, 'company:0000320193');
  assert.equal(p.company.props.name, 'Apple Inc.');
  assert.equal(p.securities[0].node.props.ticker, 'AAPL');
  assert.equal(p.industry[0].node.props.sic, '3571');
  assert.equal(p.headquarters[0].node.id, 'region:CA');
  assert.equal(p.formerNames[0].provenance.validTo, '2007-01-04');
  assert.equal(p.filings.length, 2, 'Form 4 is not a key filing');
  for (const e of g.edges.values()) {
    assert.match(e.provenance.source, /^https:\/\/data\.sec\.gov\/submissions\/CIK0000320193\.json$/);
    assert.ok(e.provenance.evidence && e.provenance.verification && e.provenance.observedAt);
  }
  assert.equal(fromSecSubmission({}).nodes.size, 0);
});

test('merged graphs answer "who shares this industry / region", with evidence from both companies', () => {
  const g = new Graph()
    .merge(fromSecSubmission(sub('320193', 'Apple Inc.', 'AAPL', '3571', 'CA')))
    .merge(fromSecSubmission(sub('1', 'Dell', 'DELL', '3571', 'TX')))
    .merge(fromSecSubmission(sub('2', 'Chipco', 'CHIP', '3674', 'CA')));
  const ind = related(g, 'company:0000320193', 'industry');
  assert.deepEqual(ind.map((r) => r.company.props.name), ['Dell']);
  assert.equal(ind[0].evidence.length, 2);
  const reg = related(g, 'company:0000320193', 'region');
  assert.deepEqual(reg.map((r) => r.company.props.name), ['Chipco']);
  // Idempotent merge and JSON round trip
  const before = g.edges.size;
  g.merge(fromSecSubmission(sub('1', 'Dell', 'DELL', '3571', 'TX')));
  assert.equal(g.edges.size, before);
  assert.equal(Graph.fromJSON(JSON.parse(JSON.stringify(g.toJSON()))).edges.size, before);
});
