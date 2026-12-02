// REL: company connections from the SEC knowledge graph (graph.js). Builds a graph from the EDGAR submissions of the
// current symbol and the watchlist, then shows what the filer reported and which of those companies share an
// industry or a home region. Every line links back to its SEC source.
import { Graph, related, profile } from '../graph.js';
import { filings } from './data.js';
import { PANELS } from './panels/registry.js';
import { S } from './state.js';
import { $, esc } from './util.js';

const prov = (p) => `<a class="muted" style="font-size:11px" href="${esc(p.source)}" target="_blank" rel="noopener noreferrer" title="${esc(`${p.evidence} · ${p.verification}`)}">source</a>`;

PANELS.REL = async function REL(body, sym) {
  const syms = [...new Set([sym, ...(S.watchlist || [])])].slice(0, 12);
  body.innerHTML = `<p class="muted" data-relmsg>Reading SEC filings for ${syms.length} symbol(s)…</p>`;
  const g = new Graph();
  const failed = [];
  await Promise.all(syms.map(async (s) => {
    try { const d = await filings(s); if (d.graph) g.merge(Graph.fromJSON(d.graph)); } catch { failed.push(s); }
  }));
  const self = g.in(`security:${sym}`, 'issued_by')[0]?.from;
  if (!self) {
    body.innerHTML = `<p class="muted" data-relmsg>No SEC company record for ${esc(sym)} right now${failed.includes(sym) ? ' (SEC EDGAR could not be reached)' : ' (funds and non-US companies are not covered)'}. Try again later or pick a US-listed company.</p>`;
    return;
  }
  const p = profile(g, self);
  const list = (xs, f) => xs.map((x) => `<li>${f(x)} ${prov(x.provenance)}</li>`).join('');
  const rel = (via) => related(g, self, via);
  const ind = rel('industry'), reg = rel('region');
  body.innerHTML = `<div data-rel>
    <h3 style="margin:0 0 4px">${esc(p.company.props.name)} <span class="muted mono" style="font-size:12px">CIK ${esc(p.company.props.cik)}</span></h3>
    <p class="muted" style="font-size:12px;margin:0 0 8px">Relationships below are what the company reported to the SEC. Nothing is inferred or guessed.</p>
    <ul style="font-size:13px">
      ${list(p.securities, (x) => `Security <span class="mono">${esc(x.node.props.ticker)}</span>${x.node.props.exchange ? ` on ${esc(x.node.props.exchange)}` : ''}`)}
      ${list(p.industry, (x) => `Industry: ${esc(x.node.props.name || '')} (SIC ${esc(x.node.props.sic)})`)}
      ${list(p.headquarters, (x) => `Headquartered in ${esc(x.provenance.city || '')} ${esc(x.node.props.code)}`)}
      ${list(p.incorporation, (x) => `Incorporated in ${esc(x.node.props.code)}`)}
      ${list(p.formerNames, (x) => `Formerly named ${esc(x.node.props.name)}${x.provenance.validTo ? ` (until ${esc(x.provenance.validTo)})` : ''}`)}
    </ul>
    <h4>Same industry, among the companies loaded</h4>
    <ul style="font-size:13px" data-relind>${ind.map((r) => `<li>${esc(r.company.props.name)} (${esc(r.via.props.name || r.via.props.sic)}) ${prov(r.evidence[1])}</li>`).join('') || '<li class="muted">None of your watchlist companies share its SIC code.</li>'}</ul>
    <h4>Same home state or country, among the companies loaded</h4>
    <ul style="font-size:13px">${reg.map((r) => `<li>${esc(r.company.props.name)} (${esc(r.via.props.code)}) ${prov(r.evidence[1])}</li>`).join('') || '<li class="muted">None.</li>'}</ul>
    <h4>Recent key filings</h4>
    <ul style="font-size:13px">${p.filings.map((x) => `<li><a href="${esc(x.node.props.url)}" target="_blank" rel="noopener noreferrer">${esc(x.node.props.form)}</a> filed ${esc(x.node.props.filed)}${x.node.props.period ? ` for ${esc(x.node.props.period)}` : ''}</li>`).join('') || '<li class="muted">None in the recent list.</li>'}</ul>
    <p class="muted" style="font-size:12px">Graph built from ${syms.length - failed.length} of ${syms.length} symbols (current + watchlist)${failed.length ? `; unavailable: ${esc(failed.join(', '))}` : ''}. Supplier, customer and facility links need data Compass doesn't have yet (see docs/IMPLEMENTATION_PLAN.md).</p></div>`;
};
