// SYS: System monitor (directive v3 §14) and founder metrics (product metrics dashboard).
// Every number shown comes from a real counter: /api/system (this server process), this tab's worker and cache
// counters, and /api/event for the founder (needs the ADMIN_TOKEN, kept only in this tab's sessionStorage).
import { PANELS } from './panels/registry.js';
import { jobStats } from './btworker.js';
import { cacheStats } from './data.js';
import { $, esc } from './util.js';
import { registry } from '../registry.js';

const TOKEN_KEY = 'compass.adminToken';
const tokenGet = () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const tokenSet = (t) => { try { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* blocked */ } };
const HEALTH = { ok: 'up', degraded: 'warn', down: 'down', 'not configured': 'muted', unused: 'muted', off: 'muted', 'serving (simulated)': 'warn' };
const ago = (iso) => { if (!iso) return '—'; const s = Math.round((Date.now() - Date.parse(iso)) / 1000); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`; };
const n = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));

async function getJson(url, token) {
  const r = await fetch(url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { status: r.status });
  return body;
}

function clientHtml() {
  const jobs = Object.entries(jobStats);
  const c = cacheStats || {};
  const reqs = (c.memory || 0) + (c.store || 0) + (c.shared || 0) + (c.network || 0);
  const hit = reqs ? (((c.memory || 0) + (c.store || 0) + (c.shared || 0)) / reqs) * 100 : null;
  return `<h4>This tab</h4>
    <div class="tiles stats">
      <div class="tile"><span>Cache hit rate</span><b>${hit == null ? '—' : `${hit.toFixed(0)}%`}</b></div>
      <div class="tile"><span>Requests: memory · stored · shared · network</span><b class="mono" style="font-size:13px">${c.memory || 0} · ${c.store || 0} · ${c.shared || 0} · ${c.network || 0}</b></div>
      <div class="tile"><span>Failed requests</span><b class="${c.errors ? 'down' : ''}">${c.errors || 0}</b></div>
    </div>
    ${jobs.length ? `<div class="scan-wrap"><table class="scan" data-jobs><tr><th style="text-align:left">Worker job</th><th>Runs</th><th>Failures</th><th>Avg ms</th><th>Last ms</th><th style="text-align:left">Last error</th></tr>
      ${jobs.map(([k, s]) => `<tr><td style="text-align:left" class="mono">${esc(k)}</td><td>${s.runs}</td><td class="${s.failures ? 'down' : ''}">${s.failures}</td><td>${s.runs ? Math.round(s.totalMs / s.runs) : '—'}</td><td>${s.lastMs ?? '—'}</td><td style="text-align:left" class="muted">${esc(s.lastError || '')}</td></tr>`).join('')}</table></div>`
      : '<p class="muted" style="font-size:12px">No worker jobs in this tab yet (backtests, counsel reads and evidence reports run in a background worker and appear here).</p>'}`;
}

function modelsHtml() {
  const fmt = (m) => (m == null ? '—' : typeof m === 'string' ? esc(m) : esc(Object.entries(m).map(([k, v]) => `${k} ${typeof v === 'number' ? +v.toFixed(3) : typeof v === 'object' ? '…' : v}`).join(', ')));
  return `<h4>Model registry</h4><div class="scan-wrap"><table class="scan" data-models><tr><th style="text-align:left">Model</th><th style="text-align:left">Status</th><th style="text-align:left">Version</th><th style="text-align:left">Metrics</th><th style="text-align:left">Known weaknesses</th></tr>
    ${registry().map((m) => `<tr><td style="text-align:left"><span class="mono">${esc(m.id)}</span><div class="muted" style="font-size:11px">${esc(m.family)}</div></td><td style="text-align:left" class="${m.status === 'trained' || m.status.startsWith('active') ? 'up' : 'warn'}">${esc(m.status)}</td><td style="text-align:left" class="mono">${esc(m.version ?? '—')}</td><td style="text-align:left;font-size:12px">${fmt(m.metrics)}</td><td style="text-align:left;font-size:12px" class="muted">${esc(m.knownWeaknesses.join('; '))}</td></tr>`).join('')}</table></div>`;
}

function serverHtml(sys) {
  return `<p class="muted" style="font-size:12px;margin:0 0 6px">${esc(sys.scope)} Up ${Math.round(sys.uptimeSeconds / 60)} min.</p>
    <div class="scan-wrap"><table class="scan" data-providers><tr><th style="text-align:left">Provider</th><th>Status</th><th>Calls</th><th>Failures</th><th>p50 / p95 ms</th><th>Last success</th><th style="text-align:left">Last error</th></tr>
    ${sys.providers.map((p) => `<tr><td style="text-align:left" title="${esc(p.licence)}">${esc(p.name)}<div class="muted" style="font-size:11px">${esc(p.coverage.datasets.join(', '))}</div></td>
      <td class="${HEALTH[p.health] || ''}">${esc(p.health)}${p.circuit === 'open' ? ' (circuit open)' : ''}</td><td>${p.calls}</td><td class="${p.failures ? 'down' : ''}">${p.failures}</td>
      <td class="mono">${p.latencyMs.p50 ?? '—'} / ${p.latencyMs.p95 ?? '—'}</td><td>${ago(p.lastSuccess)}</td>
      <td style="text-align:left" class="muted" style="font-size:11px">${p.lastError ? `${esc(p.lastError.type)}: ${esc(p.lastError.message)}` : ''}</td></tr>`).join('')}</table></div>
    <h4>Processing pipeline</h4>
    <ol class="pipeline" data-pipeline>${sys.pipeline.map((s) => `<li class="pl-${s.status}"><b>${esc(s.stage)}</b> <span class="badge ${s.status === 'built' ? 'live' : s.status === 'partial' ? '' : 'demo'}">${esc(s.status)}</span><div class="muted" style="font-size:12px">${esc(s.detail)}</div></li>`).join('')}</ol>`;
}

function aiHtml(ai) {
  if (!ai) return '';
  return `<h4>AI usage (${esc(ai.window)})</h4><div class="tiles stats" data-ai>
    <div class="tile"><span>Requests</span><b>${ai.requests}</b></div><div class="tile"><span>Failure rate</span><b>${ai.failureRatePct == null ? '—' : `${ai.failureRatePct}%`}</b></div>
    <div class="tile"><span>Latency p50 / p95</span><b class="mono" style="font-size:13px">${ai.latencyMs.p50 ?? '—'} / ${ai.latencyMs.p95 ?? '—'} ms</b></div>
    <div class="tile"><span>Tokens in / out</span><b class="mono" style="font-size:13px">${ai.tokens.input} / ${ai.tokens.output}</b></div>
    <div class="tile"><span>Estimated cost</span><b>${ai.estimatedCostUsd == null ? '—' : `$${ai.estimatedCostUsd}`}</b></div>
    <div class="tile"><span>Per request</span><b>${ai.costPerRequestUsd == null ? '—' : `$${ai.costPerRequestUsd}`}</b></div></div>
    ${ai.costNote ? `<p class="muted" style="font-size:12px">${esc(ai.costNote)}</p>` : ''}
    <p class="muted" style="font-size:12px">Model policy: ${Object.entries(ai.policy).map(([t, p]) => `${esc(t)} → <span class="mono">${esc(p.model)}</span>`).join(', ')}</p>`;
}

function metricsHtml(m) {
  const f = m.productFunnel?.steps || {};
  const a = m.activation, e = m.engagement, r = m.retention;
  const cell = (x) => (x == null ? '<span class="muted">n/a</span>' : x);
  return `${m.caveat ? `<p class="warn" style="font-size:12px">⚠ ${esc(m.caveat)}</p>` : ''}
    <div class="tiles stats" data-metrics>
      <div class="tile"><span>North star: ${esc(m.northStar.name)} (this week)</span><b>${m.northStar.thisWeek}</b></div>
      <div class="tile"><span>Visitors (all time, ${esc(m.environment)})</span><b>${m.visitors}</b></div>
      <div class="tile"><span>WAU · MAU</span><b>${e.wau} · ${e.mau}</b></div>
      <div class="tile"><span>Research WAU · MAU</span><b>${e.researchWau} · ${e.researchMau}</b></div>
      <div class="tile"><span>First value rate</span><b>${a.firstValueRatePct}%</b></div>
      <div class="tile"><span>Median minutes to first value</span><b>${n(a.medianMinutesToFirstValue, 1)}</b></div>
      <div class="tile"><span>Workflow completion</span><b>${a.workflowCompletionPct == null ? '—' : `${a.workflowCompletionPct}%`}</b></div>
      <div class="tile"><span>Onboarding completed</span><b>${a.onboardingCompletedPct}%</b></div>
      <div class="tile"><span>D1 · D7 · D30 retention</span><b class="mono" style="font-size:13px">${r.d1.pct}% · ${r.d7.pct}% · ${r.d30.pct}%</b></div>
    </div>
    <h4>Funnel</h4><div class="scan-wrap"><table class="scan"><tr>${Object.keys(f).map((k) => `<th>${esc(k)}</th>`).join('')}</tr><tr>${Object.values(f).map((v) => `<td>${cell(v)}</td>`).join('')}</tr></table></div>
    ${m.productFunnel?.largestDropOff ? `<p style="font-size:13px">Largest drop-off: <b>${esc(m.productFunnel.largestDropOff.from)} → ${esc(m.productFunnel.largestDropOff.to)}</b> (${m.productFunnel.largestDropOff.conversion}% continue).</p>` : ''}
    <h4>Weekly cohorts (% doing research in week 0…5)</h4>
    <div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">First week</th><th>Size</th>${[0, 1, 2, 3, 4, 5].map((k) => `<th>W${k}</th>`).join('')}</tr>
      ${r.weeklyCohorts.map((c) => `<tr><td style="text-align:left" class="mono">${esc(c.week)}</td><td>${c.size}</td>${c.researchPctByWeek.map((p) => `<td>${p}%</td>`).join('')}</tr>`).join('') || '<tr><td colspan="8" class="muted">No visitors yet.</td></tr>'}</table></div>
    <h4>Acquisition</h4><div class="scan-wrap"><table class="scan"><tr><th style="text-align:left">Channel</th><th>Visitors</th><th>Activated</th><th>First value</th></tr>
      ${Object.entries(m.acquisition.channels).map(([k, c]) => `<tr><td style="text-align:left" class="mono">${esc(k)}</td><td>${c.visitors}</td><td>${c.activated}</td><td>${c.firstValue}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No visitors yet.</td></tr>'}</table></div>
    <h4>Feedback (${m.feedback.count}${m.feedback.avgRating != null ? `, average ${m.feedback.avgRating}/5` : ''})</h4>
    ${m.feedback.latest.length ? `<ul style="font-size:13px">${m.feedback.latest.map((x) => `<li><span class="badge">${esc(x.kind)}</span> ${x.rating ? `${x.rating}/5 ` : ''}${esc(x.text || '')}${x.contact ? ` <span class="muted">· ${esc(x.contact)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted">No feedback yet.</p>'}
    <p class="muted" style="font-size:12px">Revenue metrics (conversion, MRR, churn) start when pricing is introduced; nothing is charged today. Definitions: docs/startup/PRODUCT_METRICS.md. Stored in: ${esc(m.store)}.</p>`;
}

PANELS.SYS = async function SYS(body, sym, opt = {}) {
  const tab = opt.tab || 'system';
  body.innerHTML = `<div class="row" role="tablist" style="margin-bottom:10px"><button role="tab" aria-selected="${tab === 'system'}" class="${tab === 'system' ? 'primary' : ''}" data-tab="system">System</button><button role="tab" aria-selected="${tab === 'founder'}" class="${tab === 'founder' ? 'primary' : ''}" data-tab="founder">Founder metrics</button><button data-refresh style="margin-left:auto">Refresh</button></div><div data-sysout><p class="muted">Loading…</p></div>`;
  body.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => PANELS.SYS(body, sym, { tab: b.dataset.tab }); });
  $('[data-refresh]', body).onclick = () => PANELS.SYS(body, sym, { tab });
  const out = $('[data-sysout]', body);
  const token = tokenGet();
  if (tab === 'system') {
    try {
      const sys = await getJson('/api/system', token);
      out.innerHTML = serverHtml(sys) + modelsHtml() + clientHtml() + aiHtml(sys.ai);
    } catch (e) {
      out.innerHTML = `<p class="down">Could not reach the server status (${esc(e.message)}).</p>${clientHtml()}`;
    }
    return;
  }
  const askToken = (msg) => {
    out.innerHTML = `<form data-tokform class="row" style="gap:8px;flex-wrap:wrap"><label>Admin token <input type="password" name="t" autocomplete="off" style="width:260px"></label><button class="primary" type="submit">Show metrics</button></form><p class="muted" style="font-size:12px">${esc(msg)} The token is the ADMIN_TOKEN you set on the server; it stays in this tab only.</p>`;
    $('[data-tokform]', out).onsubmit = (e) => { e.preventDefault(); tokenSet(String(new FormData(e.target).get('t') || '').trim()); PANELS.SYS(body, sym, { tab: 'founder' }); };
  };
  if (!token) return askToken('Founder metrics are private.');
  try {
    const m = await getJson('/api/event', token);
    out.innerHTML = `<div class="row" style="justify-content:flex-end"><button class="link" data-forget>Forget token</button></div>${metricsHtml(m)}`;
    $('[data-forget]', out).onclick = () => { tokenSet(''); PANELS.SYS(body, sym, { tab: 'founder' }); };
  } catch (e) {
    if (e.status === 401) { tokenSet(''); return askToken('That token was not accepted.'); }
    if (e.status === 404) return (out.innerHTML = `<p class="muted">${esc(e.message)}</p>`);
    out.innerHTML = `<p class="down">Could not load metrics (${esc(e.message)}).</p>`;
  }
};
