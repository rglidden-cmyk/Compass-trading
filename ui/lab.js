// Strategy laboratory: one research page per version, from the catalog and the published records.
import { mountShell } from './shell.js';
import { $, $$, esc, num, pct, spct, records } from './fmt.js';
import { bookedDays } from '../paper-book.js';
import { STRATEGIES, byId, statusOf, ROLE_LABEL, describeSettings, stepsOf, CHAMPION_FROZEN, MIN_PAPER_DAYS } from './catalog.js';
import { badge, perfTable, foldBtn, wireFolds } from './render.js';
import { versionStands } from './standing.js';
import { marker, travel, swap, riseIn } from './motion.js';

mountShell('lab');
const rec = await records();
const champ = byId.champion;
wireFolds($('#detail'));

function list(active) {
  const groups = [['champion', 'Champion'], ['challenger', 'Challengers'], ['ablation', 'Ablations'], ['benchmark', 'Benchmarks']];
  $('#stratList').innerHTML = groups.map(([role, label]) => {
    const items = STRATEGIES.filter((s) => s.role === role); if (!items.length) return '';
    return `<div class="group-label">${label}</div><ul class="strat-list">${items.map((s) => { const st = statusOf(s, { paper: rec.paper }); const cc = rec.crosscheck?.results?.[s.id];
      // Name, then what it does, then a foot with its status and its Sharpe: the name has the row to itself (beside the
      // badge it wrapped in 6 of 24 rows), and the Sharpe values line up at the right edge instead of starting a line.
      return `<li><button type="button" data-id="${s.id}" aria-current="${s.id === active}"><span class="nm">${esc(s.name)}</span><span class="sub">${esc(s.short)}</span><span class="foot"><span class="badge ${st.tone}">${esc(st.key === 'insufficient' ? 'Insufficient obs.' : st.label)}</span>${cc ? `<span class="shp" title="Sharpe ratio from the cross-market check on funds the strategy was never tuned on (see Evidence on this page). Not the holdout or the paper record.">Sharpe ${num(cc.sharpe)}</span>` : ''}</span></button></li>`; }).join('')}</ul>`;
  }).join('');
}

// The settings, in plain words (catalog.js): what this version does differently first, beside what the champion does, and
// the settings it shares one click away. A benchmark has no settings, only what it holds.
function settingsDiff(s) {
  const head = (cols) => `<thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>`;
  const rows = describeSettings(s);
  if (!rows) return `<div class="tablewrap"><table class="cardtable setting-diff" aria-label="What ${esc(s.name)} holds">${head(['Fund', 'Share of the money'])}<tbody>${Object.entries(s.settings).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${pct(v, 0)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small-note">A benchmark holds fixed shares and follows no rules, so it has no settings to compare with the champion's. Their results are side by side on the <a href="/evidence.html">Evidence</a> page.</p>`;
  const plain = (list, label, later = []) => `<div class="tablewrap"><table class="cardtable setting-diff" aria-label="${esc(label)}">${head(['Setting', 'Value'])}${[...new Set(list.map((r) => r.group))].map((g) => `<tbody${later.includes(g) ? ' data-f="settings"' : ''}><tr class="sd-g"><th scope="rowgroup" colspan="2">${esc(g)}</th></tr>${list.filter((r) => r.group === g).map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('')}</tbody>`).join('')}</table></div>`;
  // The champion's own list is long on a phone: how it picks and shares comes first, how it manages risk and trades waits.
  if (s.id === 'champion') {
    const later = ['Risk', 'Trading'], n = rows.filter((r) => later.includes(r.group)).length;
    return `<div data-fbox>${plain(rows, "The champion's settings", later)}${foldBtn('settings', `Show the ${n} risk and trading settings`, 'Hide the risk and trading settings')}</div>`;
  }
  const diff = rows.filter((r) => r.differs), same = rows.filter((r) => !r.differs);
  return `<h3 class="sd-h">${diff.length === 1 ? 'One setting differs' : `${diff.length} settings differ`} from the champion</h3>
    <div class="tablewrap"><table class="cardtable setting-diff" aria-label="How ${esc(s.name)} differs from the champion">${head(['Setting', 'Champion', s.name])}<tbody>${diff.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td class="sd-was">${esc(r.champion)}</td><td class="chg">${esc(r.value)}</td></tr>`).join('')}</tbody></table></div>
    <details class="rd-gloss sd-same"><summary>The other ${same.length} settings are the same</summary>${plain(same, 'Settings shared with the champion')}</details>`;
}

// What it does, before the exact rules: four plain steps, with the ones this version changes marked.
function steps(s) {
  const list = stepsOf(s); if (!list) return '';
  const n = list.filter((x) => x.changed).length, own = s.id === 'champion';
  return `<div class="card legs"><div class="card-h"><h3>In plain words</h3><div class="tools"><span class="small-note">${own ? 'What it does, in four steps' : `${n} of 4 steps ${n === 1 ? 'differs' : 'differ'} from the champion`}</span></div></div>
    <ol>${list.map((x) => `<li${x.changed ? ' class="chg"' : ''}><div><h4>${esc(x.title)}${x.changed ? ' <span class="badge info">Changed</span>' : ''}</h4><p>${esc(x.text)}</p></div></li>`).join('')}</ol></div>`;
}

function evidence(s) {
  const out = [], cc = rec.crosscheck?.results?.[s.id], ew = rec.crosscheck?.equalWeight;
  if (s.id === 'champion' && rec.portfolio) out.push(`<div class="card"><div class="card-h"><h3>Holdout (out-of-sample)</h3><div class="tools"><span class="era hist">Historical</span></div></div><div class="card-b flush">${perfTable([['Champion', rec.portfolio.holdout.portfolio, true], ['Equal weight', rec.portfolio.holdout['equal weight']], ['60/40', rec.portfolio.holdout['60/40']], ['SPY', rec.portfolio.holdout.SPY]], { first: 'Last 30% of dates' })}</div></div>`);
  if (s.id === 'aggressive' && rec.portfolio) out.push(`<div class="card"><div class="card-h"><h3>Holdout (out-of-sample)</h3><div class="tools"><span class="era hist">Historical</span></div></div><div class="card-b flush">${perfTable([['Aggressive', rec.portfolio.holdout.aggressive, true], ['Champion', rec.portfolio.holdout.portfolio], ['Equal weight', rec.portfolio.holdout['equal weight']]], { first: 'Last 30% of dates' })}</div></div>`);
  if (s.id === 'champion' && rec.backcast) out.push(`<div class="card"><div class="card-h"><h3>Backcast ${esc(rec.backcast.span)}</h3><div class="tools"><span class="era hist">Historical</span></div></div><div class="card-b flush">${perfTable([['Champion', rec.backcast.results.portfolio, true], ['60/40', rec.backcast.results['60/40']], ['Equal weight', rec.backcast.results['equal weight']], ['SPY', rec.backcast.results.SPY]], { first: '1996–2018' })}</div></div>`);
  if (cc) out.push(`<div class="card"><div class="card-h"><h3>Cross-market check</h3><div class="tools"><span class="era hist">Historical</span><span class="pill overfit">${esc(cc.verdict)}</span></div></div><div class="card-b">
    <div class="metrics"><div class="metric"><div class="m-l">Sharpe</div><div class="m-v">${num(cc.sharpe)}</div><div class="m-s">equal weight <b>${num(ew?.sharpe)}</b></div></div><div class="metric"><div class="m-l">After ${rec.crosscheck.tries} tries</div><div class="m-v">${num(cc.haircutSharpe)}</div><div class="m-s">Harvey–Liu haircut</div></div><div class="metric"><div class="m-l">Return / yr</div><div class="m-v">${pct(cc.cagr)}</div><div class="m-s">equal weight <b>${pct(ew?.cagr)}</b></div></div><div class="metric"><div class="m-l">Worst drawdown</div><div class="m-v">−${pct(cc.maxDD)}</div><div class="m-s">equal weight <b>−${pct(ew?.maxDD)}</b></div></div></div>
    <p class="small-note" style="margin:10px 0 0">${rec.crosscheck.funds} never-used funds, ${esc(rec.crosscheck.span)}. Skill score ${cc.score}/100. Rank ${Object.values(rec.crosscheck.results).filter((x) => x.sharpe > cc.sharpe).length + 1} of ${rec.crosscheck.tries} by Sharpe.</p></div></div>`);
  const p = rec.paper, inPaper = p?.books?.[s.id];
  const days = inPaper ? bookedDays(p.entries, s.id) : 0;
  out.push(`<div class="card"><div class="card-h"><h3>Forward paper record</h3><div class="tools"><span class="era fwd">Forward</span></div></div><div class="card-b">${inPaper
    ? `<dl class="kv"><dt>In the record since</dt><dd>${esc(inPaper.since || p.started)}</dd><dt>Trading days booked</dt><dd>${days}</dd><dt>Total so far</dt><dd>${spct((p.entries.at(-1)?.books?.[s.id]?.equity ?? 1) - 1, 2)}</dd><dt>Days until a verdict</dt><dd>${Math.max(0, MIN_PAPER_DAYS - days)}</dd></dl>`
    : `<p class="muted" style="margin:0">${s.book === 'late' ? 'Pre-registered as a later challenger. Its forward book has not started in the published record yet; it begins on the first daily run after registration.' : 'Not tracked in the paper record.'}</p>`}</div></div>`);
  return out.join('');
}

function detail(id) {
  const s = byId[id] || champ, st = statusOf(s, { paper: rec.paper });
  // Moving to another strategy: the highlight travels from the old one to the new one, and the page about it rises
  // into place (motion.js; nothing moves under Reduce motion).
  const was = $('#stratList [aria-current="true"]'), wasRect = was?.getBoundingClientRect(), first = !$('#detail').children.length;
  list(s.id);
  if (was && was.dataset.id !== s.id) travel($('#stratList'), wasRect, $('#stratList [aria-current="true"]'));
  swap($('#detail'), () => page(s, st), { instant: first });
}

// The written rules, in the words of whoever builds it. Below the plain steps, and behind a button on a phone.
function rules(s) {
  const body = `<p>${esc(s.description)}</p>
    <h3>Signal generation</h3><p>${esc(s.signal)}</p>
    <h3>Portfolio construction</h3><p>${esc(s.construction)}</p>
    <h3>Risk controls</h3><p>${esc(s.risk)}</p>
    <h3>Data requirements</h3><p>${esc(s.data)}</p>
    <h3>Research it draws on</h3><p>${esc(s.cite)}</p>`;
  if (s.role === 'benchmark') return `<div class="card"><div class="card-b prose">${body}</div></div>`;
  return `<div class="card" data-fbox><div class="card-h"><h3>The exact rules</h3></div><div class="card-b prose" data-f="rules">${body}</div>${foldBtn('rules', 'Read the exact rules', 'Hide the exact rules')}</div>`;
}

function page(s, st) {
  const v = versionStands(s, rec);
  $('#detail').innerHTML = `
    <div class="detail-head"><h2>${esc(s.name)}</h2><span class="badge ${s.role === 'champion' ? 'solid' : ''}">${ROLE_LABEL[s.role]}</span>${badge(st)}</div>
    <div class="vstand"><h3>${s.role === 'benchmark' ? 'What is it?' : 'Does it work?'}</h3><p class="vd-t">${esc(v.title)}</p>${v.lines.map((x) => `<p>${esc(x)}</p>`).join('')}</div>
    <div class="toolbar" style="margin-top:12px">${s.role !== 'benchmark' ? `<a class="btn sm primary" href="/backtest.html?v=${s.id}">Backtest this version</a>` : ''}<a class="btn sm" href="/evidence.html#crosscheck">All versions compared</a>${s.id !== 'champion' ? `<button type="button" class="btn sm ghost" data-tab="1">${s.role === 'benchmark' ? 'What it holds' : 'Compare with champion'}</button>` : ''}</div>
    <div class="tabs" role="tablist" aria-label="Sections">${['How it works', 'Settings', 'Evidence', 'History'].map((t, i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${t}</button>`).join('')}</div>
    <div role="tabpanel" id="panel-0" aria-labelledby="tab-0" class="how">${steps(s)}${rules(s)}</div>
    <div role="tabpanel" id="panel-1" aria-labelledby="tab-1" hidden>${settingsDiff(s)}<p class="small-note" style="margin-top:12px">The paper record and the cross-market check run on these same settings. They never change once a version has started: a new idea gets a new version.</p></div>
    <div role="tabpanel" id="panel-2" aria-labelledby="tab-2" hidden><div class="stack">${evidence(s)}</div></div>
    <div role="tabpanel" id="panel-3" aria-labelledby="tab-3" hidden><div class="tablewrap"><table class="cardtable"><thead><tr><th scope="col">Date</th><th scope="col">Event</th></tr></thead><tbody>${(s.history || [[CHAMPION_FROZEN, s.book === 'early' ? 'Registered with the paper record on its first day.' : 'Pre-registered as a later challenger.'], ...(rec.crosscheck?.results?.[s.id] ? [[rec.crosscheck.date, 'Cross-market check (one run).']] : [])]).map(([d, e]) => `<tr><td class="mono">${esc(d)}</td><td style="white-space:normal">${esc(e)}</td></tr>`).join('')}</tbody></table></div></div>`;
  const tabs = $$('#detail [role=tab]'), bar = $('#detail [role=tablist]');
  marker(bar, '[aria-selected="true"]');
  const sel = (i) => {
    const moved = tabs[i].getAttribute('aria-selected') !== 'true';
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; $(`#panel-${j}`).hidden = i !== j; });
    tabs[i].focus();
    marker(bar, '[aria-selected="true"]');
    if (moved) riseIn($(`#panel-${i}`), { stagger: 30 });
  };
  tabs.forEach((t, i) => { t.addEventListener('click', () => sel(i)); t.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') sel((i + 1) % tabs.length); if (e.key === 'ArrowLeft') sel((i + tabs.length - 1) % tabs.length); }); });
  // "Compare with champion" opens the Settings tab, where every setting is shown against the champion's.
  $('#detail [data-tab]')?.addEventListener('click', (e) => sel(Number(e.currentTarget.dataset.tab)));
}

$('#stratList').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { history.replaceState(null, '', `#${b.dataset.id}`); detail(b.dataset.id); $('#detail').scrollIntoView({ block: 'start', behavior: 'auto' }); } });
window.addEventListener('hashchange', () => detail(location.hash.slice(1)));
detail(location.hash.slice(1) || 'champion');
// The list is a box of its own: a column that scrolls on a computer, a sideways row of cards on a phone. While there
// is more of it past the edge, that edge fades (.at-end once the last one is in view; .moved once the top has gone).
// A link to one strategy (lab.html#id, from search or the evidence page) brings its row into the box, without moving
// the page: it used to stay out of sight below the fold of the box.
{
  const L = $('#stratList');
  const edge = () => {
    L.classList.toggle('at-end', L.scrollLeft + L.clientWidth >= L.scrollWidth - 2 && L.scrollTop + L.clientHeight >= L.scrollHeight - 2);
    L.classList.toggle('moved', L.scrollTop > 2);
  };
  const reveal = () => {
    const a = $('#stratList [aria-current="true"]'); if (!a) return;
    const lr = L.getBoundingClientRect(), ar = a.getBoundingClientRect();
    if (L.scrollHeight > L.clientHeight + 1 && (ar.top < lr.top || ar.bottom > lr.bottom)) L.scrollTop += ar.top - lr.top - L.clientHeight / 3;
    if (L.scrollWidth > L.clientWidth + 1 && (ar.left < lr.left || ar.right > lr.right)) L.scrollLeft += ar.left - lr.left - 12;
    edge();
  };
  L.addEventListener('scroll', edge, { passive: true }); addEventListener('resize', edge);
  addEventListener('hashchange', reveal); reveal();
}
window.__pageReady = true;
