// DATA: the data center. Which providers are on, and the provenance and quality of the price history behind
// your watchlist, so nothing simulated or broken can pass for real market history.
import { qualityLabel } from '../dataquality.js';
import { api, researchBars } from './data.js';
import { PANELS } from './panels/registry.js';
import { S } from './state.js';
import { esc, skeleton } from './util.js';

PANELS.DATA = async function DATA(body) {
  body.innerHTML = skeleton('Checking data sources…', 6);
  const syms = [...new Set(['SPY', ...S.watchlist])].slice(0, 20);
  const [st, macro, rows] = await Promise.all([
    api('status', 60000).catch(() => null),
    api('macro', 3600000).catch(() => ({ available: false, reason: 'unreachable' })),
    Promise.all(syms.map((s) => researchBars(s, '5Y').then((d) => ({ s, d }), (e) => ({ s, err: e.message })))),
  ]);
  if (!body.isConnected) return;
  const on = (x) => `<span class="badge ${x ? 'live' : 'demo'}">${x ? 'ON' : 'OFF'}</span>`;
  body.innerHTML = `<div class="counsel">
    <section><h4>Providers</h4><div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">Source</th><th>Status</th><th style="text-align:left">Used for</th><th style="text-align:left">Without it</th></tr>
      <tr><td style="text-align:left">Alpaca market data (IEX)</td><td>${on(st?.marketData === 'alpaca')}</td><td style="text-align:left">Prices, bars, news, movers</td><td style="text-align:left">Simulated demo prices, clearly labelled</td></tr>
      <tr><td style="text-align:left">SEC EDGAR</td><td>${on(true)}</td><td style="text-align:left">Financial statements and filings, with filing dates</td><td style="text-align:left">Always on (needs SEC_USER_AGENT for best results)</td></tr>
      <tr><td style="text-align:left">FRED (St. Louis Fed)</td><td>${on(macro?.available)}</td><td style="text-align:left">Macro regimes: yield curve, inflation, unemployment</td><td style="text-align:left">${esc(macro?.available ? '' : macro?.reason || 'Off')}</td></tr>
      <tr><td style="text-align:left">AI for ASK (${esc(({ groq: 'Groq', gemini: 'Google Gemini', openrouter: 'OpenRouter', ollama: 'Ollama', anthropic: 'Anthropic' })[st?.askProvider] || 'not set')})</td><td>${on(st?.ask)}</td><td style="text-align:left">Answers to questions in the counsel</td><td style="text-align:left">The quant read still works; questions are off</td></tr></table></div>
      <p class="muted" style="font-size:12px;margin:4px 0 0">Server version ${esc(st?.version || '?')}. Keys live in the server's <span class="mono">.env</span> and never reach the browser.</p></section>
    <section><h4>Price history behind your watchlist (research view: splits and dividends adjusted)</h4>
      <div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">Symbol</th><th>Kind</th><th style="text-align:left">Provider</th><th>Adjustment</th><th>From</th><th>To</th><th>Bars</th><th>Missing days</th><th style="text-align:left">Checks</th></tr>
      ${rows.map(({ s, d, err }) => (err ? `<tr><td style="text-align:left" class="mono">${esc(s)}</td><td colspan="8" class="down" style="text-align:left">${esc(err)}</td></tr>` : `<tr>
        <td style="text-align:left" class="mono">${esc(s)}</td><td>${d.provenance?.kind === 'simulated' ? '<span class="badge demo">SIMULATED</span>' : '<span class="badge live">HISTORICAL</span>'}</td>
        <td style="text-align:left">${esc(d.provenance?.provider || '?')}${d.provenance?.feed ? ` (${esc(d.provenance.feed)})` : ''}</td><td>${esc(d.provenance?.adjustment || '?')}</td>
        <td>${esc(d.quality?.stats?.from || '—')}</td><td>${esc(d.quality?.stats?.to || '—')}</td><td>${d.quality?.stats?.bars ?? '—'}</td><td>${d.quality?.stats?.missing ?? '—'}</td>
        <td style="text-align:left" class="${d.quality?.severity === 'fail' ? 'down' : d.quality?.severity === 'warn' ? 'warn' : 'up'}">${esc(qualityLabel(d.quality))}</td></tr>`)).join('')}</table></div>
      <p class="muted" style="font-size:12px;margin:4px 0 0">Retrieved ${esc(rows.find((x) => x.d)?.d.provenance?.retrievedAt?.slice(0, 19).replace('T', ' ') || '—')} UTC (cached up to 5 minutes, then in IndexedDB). Known limits: ${esc((rows.find((x) => x.d)?.d.provenance?.limitations || []).join(' '))}</p></section>
  </div>`;
};
