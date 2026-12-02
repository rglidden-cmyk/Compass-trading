// The trading counsel's quant read (ASK panel and Simple mode). Loaded on first use; the maths runs in the worker.
import { equity } from '../core.js';
import { qualityLabel } from '../dataquality.js';
import { recordCall } from './expstore.js';
import { researchBars as bars } from './data.js';
import { runBacktestJob } from './btworker.js';
import { S, live } from './state.js';
import { $, esc, money, num, skeleton } from './util.js';

const FACTOR_NAMES = { trend: 'Trend', momentum: 'Momentum', strategies: 'Strategy poll', ml: 'Machine learning', meanReversion: 'Mean reversion', volatility: 'Volatility regime' };
const sgn = (x, d = 0) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const pctTxt = (x, d = 1) => (x == null ? '—' : `${sgn(x, d)}%`);

/** Semicircle gauge for a −100..+100 score. */
function gauge(score) {
  const ang = Math.PI * (1 - (score + 100) / 200); // 180° at −100, 0° at +100
  const R = 52, cx = 60, cy = 60;
  const pt = (a, r = R) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy - r * Math.sin(a)).toFixed(1)}`;
  const arc = (a0, a1, color) => `<path d="M${pt(a0)} A${R},${R} 0 0 1 ${pt(a1)}" fill="none" stroke="${color}" stroke-width="9"/>`;
  const seg = (s0, s1) => [Math.PI * (1 - (s0 + 100) / 200), Math.PI * (1 - (s1 + 100) / 200)];
  return `<svg class="gauge" viewBox="0 0 120 68" role="img" aria-label="Counsel score ${sgn(score)} on a scale from −100 to +100">
    ${arc(...seg(-100, -50), 'var(--down)')}${arc(...seg(-50, -20), 'color-mix(in srgb, var(--down) 55%, var(--line2))')}${arc(...seg(-20, 20), 'var(--line2)')}${arc(...seg(20, 50), 'color-mix(in srgb, var(--up) 55%, var(--line2))')}${arc(...seg(50, 100), 'var(--up)')}
    <line x1="${cx}" y1="${cy}" x2="${pt(ang, R - 20).split(',')[0]}" y2="${pt(ang, R - 20).split(',')[1]}" stroke="var(--text)" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="4" fill="var(--text)"/></svg>`;
}

/** Horizontal bar centred on zero, for scores from −1 to +1. */
const diverge = (v) => `<span class="dbar" aria-hidden="true"><i class="${v >= 0 ? 'pos' : 'neg'}" style="${v >= 0 ? 'left:50%' : `left:${50 + Math.max(-1, v) * 50}%`};width:${Math.min(1, Math.abs(v)) * 50}%"></i></span>`;

/** One-year price chart with the 50/200-day averages and the plan's entry, stop and target. */
function priceChart(pts, plan, sym) {
  const w = 600, h = 190;
  const vals = pts.flatMap((p) => [p.c, p.s50, p.s200]).filter((v) => v != null);
  if (plan) vals.push(plan.stop, plan.target);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const y = (v) => h - 8 - ((v - lo) / (hi - lo || 1)) * (h - 16);
  const x = (i) => (i / (pts.length - 1 || 1)) * w;
  const line = (k, color, wd) => {
    const seg = pts.map((p, i) => (p[k] != null ? `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}` : null)).filter(Boolean).join(' ');
    return seg ? `<polyline fill="none" stroke="${color}" stroke-width="${wd}" points="${seg}" vector-effect="non-scaling-stroke"/>` : '';
  };
  const lvl = (v, color) => `<line x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${color}" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`;
  const tag = (v, color, label) => `<span class="c-tag" style="top:${(y(v) / h) * 100}%;color:${color}">${label} ${v.toFixed(2)}</span>`;
  const first = pts[0], last = pts.at(-1);
  const chg = (last.c / first.c - 1) * 100;
  return `<figure class="cchart"><div class="c-plot"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(sym)} over the past year: ${first.c.toFixed(2)} to ${last.c.toFixed(2)} (${pctTxt(chg)}), with its 50- and 200-day averages${plan ? `, stop ${plan.stop.toFixed(2)} and target ${plan.target.toFixed(2)}` : ''}.">
    ${line('s200', 'var(--accent)', 1.2)}${line('s50', 'var(--blue)', 1.2)}${line('c', 'var(--text)', 1.8)}
    ${plan ? lvl(plan.target, 'var(--up)') + lvl(plan.stop, 'var(--down)') : ''}</svg>
    ${plan ? tag(plan.target, 'var(--up)', 'Target') + tag(plan.stop, 'var(--down)', 'Stop') : ''}
    </div><figcaption><span><i style="background:var(--text)"></i>Price</span><span><i style="background:var(--blue)"></i>50-day</span><span><i style="background:var(--accent)"></i>200-day</span><span class="muted">${esc(first.t.slice(0, 10))} → ${esc(last.t.slice(0, 10))} · ${pctTxt(chg)}</span></figcaption></figure>`;
}

/** Tiny line of the model's recent probabilities. */
function spark(vals) {
  if (vals.length < 2) return '';
  const w = 160, h = 36;
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * w).toFixed(1)},${(h - v * h).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Model odds over the last ${vals.length} days, from ${(vals[0] * 100).toFixed(0)}% to ${(vals.at(-1) * 100).toFixed(0)}%">
    <line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="var(--line2)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>
    <polyline fill="none" stroke="var(--accent)" stroke-width="1.5" points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Plan ladder: stop, entry and target on one scale. */
function ladder(p) {
  const span = p.target - p.stop;
  const at = (v) => ((v - p.stop) / span) * 100;
  return `<div class="ladder" role="img" aria-label="Stop ${money(p.stop)}, entry ${money(p.entry)}, target ${money(p.target)}: risk 1R to make ${p.rewardR}R">
    <span class="risk" style="width:${at(p.entry)}%"></span><span class="reward" style="left:${at(p.entry)}%;width:${100 - at(p.entry)}%"></span>
    <b style="left:0">Stop ${money(p.stop)}</b><b style="left:${at(p.entry)}%">Entry ${money(p.entry)}</b><b style="left:100%">Target ${money(p.target)}</b></div>`;
}

function summary(r) {
  const f = Object.entries(r.factors);
  const pos = f.filter(([, v]) => v.score > 0.05).map(([k]) => FACTOR_NAMES[k].toLowerCase());
  const neg = f.filter(([, v]) => v.score < -0.05).map(([k]) => FACTOR_NAMES[k].toLowerCase());
  return `${pos.length ? `Supported by ${pos.join(', ')}` : 'Nothing strongly supports a long'}${neg.length ? `; held back by ${neg.join(', ')}` : ''}.`;
}

/** The quant read: gauge, signals, chart, factors, stats, ML, plan and the strategy poll for `sym`. */
export async function renderCounsel(box, sym) {
  if (!box.innerHTML.trim() || !box.querySelector('.counsel')) box.innerHTML = skeleton(`Scoring ${esc(sym)}…`, 8);
  let d, r;
  try {
    d = await bars(sym, '5Y');
    const eq = equity(S.acct, live.prices);
    r = await runBacktestJob({ type: 'counsel', bars: d.bars || [], opt: { account: eq, riskPct: S.risk.riskPerTradePct, maxPositionPct: S.risk.maxPositionPct } });
  } catch { box.innerHTML = '<p class="warn">Price history is unavailable right now, so there is no quant read.</p>'; return; }
  if (!box.isConnected) return;
  if (d.quality && d.quality.severity === 'fail') { box.innerHTML = `<p class="down">${esc(qualityLabel(d.quality))} The counsel won't score ${esc(sym)} on data that fails its checks.</p>`; return; }
  if (!r) { box.innerHTML = `<p class="muted">Not enough price history for ${esc(sym)} to score it (needs 60 trading days).</p>`; return; }
  // Log the call so its 20-day outcome can be scored later (EXP → counsel monitor). Simulated calls are flagged.
  recordCall({ sym, date: r.asOf.slice(0, 10), score: r.score, stance: r.stance.key, size: r.stance.size, prob: r.ml?.prob ?? null, price: r.metrics.price, demo: !!d.demo });
  const eq = equity(S.acct, live.prices);
  const p = r.plan, m = r.metrics, ml = r.ml;
  const rows = (r.poll?.rows || []).slice().sort((a, b) => (b.oosEdgePct ?? -1e9) - (a.oosEdgePct ?? -1e9));
  const maxEdge = Math.max(10, ...rows.map((x) => Math.abs(x.oosEdgePct ?? 0)));
  const chip = (label, value, tone = '') => `<div class="chip ${tone}"><span>${label}</span><b>${value}</b></div>`;
  const tile = (label, value, tone = '') => `<div class="tile"><span>${label}</span><b class="${tone}">${value}</b></div>`;

  box.innerHTML = `<div class="counsel">
    <div class="c-hero">
      <div class="c-gauge">${gauge(r.score)}<div class="counsel-score ${cls(r.score)}">${sgn(r.score)}</div></div>
      <div class="c-verdict"><div class="c-stance ${cls(r.score)}">${esc(r.stance.label)}</div>
        <p>${esc(summary(r))}</p>
        ${r.decision ? `<p class="c-decision" data-decision style="font-size:13px;margin:4px 0">${r.decision.action === 'abstain' ? `<b class="warn">Ensemble abstains:</b> no sufficiently reliable signal (${esc(r.decision.reasons.join('; '))}).` : `<b class="up">Ensemble signal:</b> ${r.decision.factorsUsed} factors, agreement ${Math.round((r.decision.agreement ?? 0) * 100)}%.`} <details style="display:inline"><summary class="muted" style="display:inline;cursor:pointer">attribution</summary><span class="mono" style="font-size:11px"> ${r.decision.attribution.map((a) => `${esc(a.factor)} ${a.contribution >= 0 ? '+' : ''}${a.contribution}`).join(' · ')} (weights ${r.decision.attribution.map((a) => `${esc(a.factor)} ${Math.round(a.weight * 100)}%`).join(', ')})</span></details></p>` : ''}
        <div class="muted" style="font-size:12px">${esc(sym)} · close ${esc(r.asOf.slice(0, 10))} · ${num(r.bars, 0)} daily bars${d.demo ? ' · <span class="warn">DEMO data</span>' : ''}</div></div>
    </div>
    <p class="c-data muted" data-mkt>Market regime: checking SPY…</p>
    <div class="chips">
      ${r.regime ? chip('Regime', r.regime.hot ? 'Volatile' : r.regime.regime === 'trend' ? (r.regime.trendLong ? 'Trend ↑' : 'Trend ↓') : 'Range', r.regime.hot ? 'down' : r.regime.trendLong ? 'up' : '') : ''}
      ${r.composite ? chip('Composite', `${r.composite.score}/4`, r.composite.score >= 3 ? 'up' : r.composite.score <= 1 ? 'down' : '') : ''}
      ${r.ensemble ? chip('Super Ensemble', `${r.ensemble.count}/3`, r.ensemble.count >= 2 ? 'up' : r.ensemble.count === 0 ? 'down' : '') : ''}
      ${ml ? chip('ML odds up', `${(ml.prob * 100).toFixed(0)}%`, ml.prob > 0.55 ? 'up' : ml.prob < 0.45 ? 'down' : '') : ''}
      ${r.poll ? chip('Strategies in', `${r.poll.longCount}/${r.poll.total}`, r.poll.longShare > 0.6 ? 'up' : r.poll.longShare < 0.4 ? 'down' : '') : ''}
    </div>
    ${r.chart?.length > 20 ? priceChart(r.chart, p, sym) : ''}
    <section><h4>Factors <span class="muted">(weight × score makes the total)</span></h4>
      ${Object.entries(r.factors).map(([k, f]) => `<div class="factor"><span>${FACTOR_NAMES[k]}</span><span class="mono ${cls(f.score)}">${sgn(f.score * 100)}</span>${diverge(f.score)}<span class="why">${esc(f.text)}</span></div>`).join('')}
      ${r.composite ? `<p class="muted" style="font-size:12px;margin:6px 0 0">Compass Composite votes: ${esc(r.composite.text)}.</p>` : ''}
      ${r.ensemble ? `<p class="muted" style="font-size:12px;margin:2px 0 0">Super Ensemble votes: ${esc(r.ensemble.text)}.</p>` : ''}</section>
    <section><h4>Key numbers</h4><div class="tiles stats">
      ${tile('Price', money(m.price))}${tile('vs 200-day', pctTxt(m.vsSma200Pct), cls(m.vsSma200Pct))}${tile('12-1 mo momentum', pctTxt(m.mom12_1Pct), cls(m.mom12_1Pct))}
      ${tile('1 month', pctTxt(m.ret1MPct), cls(m.ret1MPct))}${tile('3 months', pctTxt(m.ret3MPct), cls(m.ret3MPct))}${tile('Off 52-wk high', pctTxt(m.offHigh52Pct), cls(m.offHigh52Pct))}
      ${tile('RSI(14)', m.rsi14 == null ? '—' : m.rsi14.toFixed(0))}${tile('ADX(14)', m.adx14 == null ? '—' : m.adx14.toFixed(0))}${tile('ATR(14)', m.atr14 == null ? '—' : `${money(m.atr14)} · ${m.atrPct.toFixed(1)}%`)}
      ${tile('Volatility', m.vol20Pct == null ? '—' : `${m.vol20Pct.toFixed(0)}% / yr`)}${tile('Max drop, 1 yr', `−${m.maxDD1YPct.toFixed(1)}%`, 'down')}${tile('Sharpe, 1 yr', m.sharpe1Y.toFixed(2), cls(m.sharpe1Y))}
    </div></section>
    ${ml ? `<section class="c-ml"><h4>Machine learning</h4>
      <div class="ml-top"><div><div class="ml-prob ${ml.prob > 0.55 ? 'up' : ml.prob < 0.45 ? 'down' : ''}">${(ml.prob * 100).toFixed(0)}%</div><div class="muted" style="font-size:12px">odds ${esc(sym)} is higher in ${ml.h} trading days</div></div>
        <div>${spark(ml.recent)}<div class="muted" style="font-size:11px">last ${ml.recent.length} days</div></div>
        <div class="ml-skill"><span>Out-of-sample skill</span><span class="dbar skill" aria-hidden="true"><i class="pos" style="left:0;width:${(ml.skill * 100).toFixed(0)}%"></i></span><b>${ml.skill >= 0.6 ? 'Good' : ml.skill >= 0.25 ? 'Some' : 'Little'}</b></div></div>
      ${ml.scorecard ? `<div class="tiles stats">${tile('AUC', ml.scorecard.auc.toFixed(3), ml.scorecard.auc > 0.52 ? 'up' : ml.scorecard.auc < 0.48 ? 'down' : '')}${tile('Hit rate', `${(ml.scorecard.hitRate * 100).toFixed(0)}%`)}${tile('Up anyway', `${(ml.scorecard.baseRate * 100).toFixed(0)}%`)}
        ${tile('When >55% sure', ml.scorecard.confidentHit == null ? '—' : `up ${(ml.scorecard.confidentHit * 100).toFixed(0)}%`)}${tile('Avg 20-day move then', pctTxt(ml.scorecard.confidentFwdPct), cls(ml.scorecard.confidentFwdPct))}${tile('Predictions tested', num(ml.scorecard.n, 0))}</div>` : ''}
      ${ml.scorecard?.logLoss != null ? `<details><summary>More model metrics (out of sample)</summary>
        <div class="tiles stats">${tile('Accuracy', `${(ml.scorecard.accuracy * 100).toFixed(0)}%`)}${tile('Precision', ml.scorecard.precision == null ? '—' : `${(ml.scorecard.precision * 100).toFixed(0)}%`)}${tile('Recall', ml.scorecard.recall == null ? '—' : `${(ml.scorecard.recall * 100).toFixed(0)}%`)}
          ${tile('F1', ml.scorecard.f1 == null ? '—' : ml.scorecard.f1.toFixed(2))}${tile('Log loss', ml.scorecard.logLoss.toFixed(3))}${tile('PR-AUC', ml.scorecard.prAuc == null ? '—' : ml.scorecard.prAuc.toFixed(3))}${tile('Brier', ml.scorecard.brier.toFixed(3))}</div>
        <table class="scan" style="margin-top:6px"><tr><th style="text-align:left">Model said</th><th>Predictions</th><th>Average said</th><th>Went up</th></tr>${ml.scorecard.calibration.filter((b) => b.n).map((b) => `<tr><td style="text-align:left">${(b.lo * 100).toFixed(0)}–${(b.lo * 100 + 10).toFixed(0)}%</td><td>${b.n}</td><td>${(b.predicted * 100).toFixed(0)}%</td><td>${(b.actual * 100).toFixed(0)}%</td></tr>`).join('')}</table>
        <p class="muted" style="font-size:12px">Accuracy is not profit: these say how well the odds rank and match what happened, nothing about costs. Labels overlap (20-day windows, daily samples), so there are fewer independent observations than predictions.</p></details>` : ''}
      <h5>Two models, averaged</h5>
      <div class="tiles stats">${tile('Logistic regression', `${(ml.models.logistic.prob * 100).toFixed(0)}% · AUC ${ml.models.logistic.auc == null ? '—' : ml.models.logistic.auc.toFixed(3)}`)}
        ${ml.models.boosted ? tile(`Boosted stumps (${ml.models.boosted.stumps})`, `${(ml.models.boosted.prob * 100).toFixed(0)}% · AUC ${ml.models.boosted.auc == null ? '—' : ml.models.boosted.auc.toFixed(3)}`) : ''}
        ${ml.gbmImportance?.length ? tile('Boosted model splits most on', esc(ml.gbmImportance[0].label)) : ''}</div>
      <h5>What drives today's prediction (logistic model)</h5>
      ${ml.drivers.map((x) => `<div class="factor"><span>${esc(x.label)}</span><span class="mono ${cls(x.push)}">${sgn(x.push, 2)}</span>${diverge(Math.max(-1, Math.min(1, x.push / 0.5)))}<span class="why">${x.push >= 0 ? 'pushes the odds up' : 'pushes the odds down'}</span></div>`).join('')}
      <p class="muted" style="font-size:12px;margin:6px 0 0">${ml.source === 'pooled' ? `Using the pooled model trained on ${ml.pooled.trainedOn} stocks${ml.pooled.trainedAt ? ` (${esc(ml.pooled.trainedAt)})` : ''}; this stock's own model says ${(ml.stockProb * 100).toFixed(0)}%.` : `A logistic model (refit monthly, ${ml.refits} times) and gradient-boosted stumps (refit quarterly) on 15 features, averaged and then calibrated on earlier predictions so the odds mean what they say. Each is trained only on outcomes known at that date, so every number above is out of sample.${ml.pooled ? '' : ' Run npm run train on real data to add a pooled model trained across ~50 stocks.'}`} AUC 0.5 is a coin flip.</p>
    </section>` : ''}
    ${p ? `<section><h4>Paper trade plan</h4>
      ${ladder(p)}
      ${r.stance.size > 0 && r.decision?.action !== 'abstain' ? `<div class="tiles stats">${tile('Shares', num(p.shares, 0))}${tile('Position', `${money(p.value, 0)}${p.capped ? ' (capped)' : ''}`)}${tile('Risk if stopped', `${money(p.risk, 0)} · ${p.riskPct}%`, 'down')}
        ${tile('Stop distance', `−${p.stopPct.toFixed(1)}%`)}${tile('Reward : risk', `${p.rewardR} : 1`)}${tile('Size vs full', `${Math.round(r.stance.size * p.volScale * 100)}%`)}</div>
        <p class="muted" style="font-size:12px;margin:4px 0 0">${r.stance.size === 1 ? 'Full' : 'Half'} risk for this stance${p.volScale < 1 ? `, scaled to ${Math.round(p.volScale * 100)}% because volatility (${m.vol20Pct.toFixed(0)}% a year) is above the 30% target` : ''}.</p>
        <div class="row" style="margin-top:8px"><button class="primary" data-plan>Open order ticket with this plan</button></div>`
      : `<p class="muted" style="margin:6px 0">No long entry at this score: the model sizes to zero below +20. If you trade it anyway: stop ${money(p.stop)}, ${num(fullShares(p, eq), 0)} shares at ${S.risk.riskPerTradePct}% risk.</p>`}</section>` : ''}
    ${r.track ? (() => { const t = r.track, os = t.outSample; const edge = os.strat && os.bh ? os.strat.totalPct - os.bh.totalPct : null; return `<section><h4>Has this score worked on ${esc(sym)}?</h4>
      <p class="muted" style="font-size:12.5px;margin:0">The same score replayed every day of the history with only the data known then: buy at +20 or more, sell below 0, costs included.</p>
      <div class="tiles stats">${tile('Score strategy', pctTxt(t.metrics.totalPct), cls(t.metrics.totalPct))}${tile('Buy &amp; hold', pctTxt(t.bh.totalPct), cls(t.bh.totalPct))}
        ${tile(`After ${esc(t.splitDate)} (unseen)`, pctTxt(os.strat?.totalPct), cls(os.strat?.totalPct))}${tile('Buy &amp; hold then', pctTxt(os.bh?.totalPct), cls(os.bh?.totalPct))}
        ${tile('Sharpe', t.metrics.sharpe.toFixed(2), cls(t.metrics.sharpe))}${tile('Worst drop', `−${t.metrics.maxDDPct.toFixed(0)}% vs −${t.bh.maxDDPct.toFixed(0)}%`)}${tile('Round trips', num(t.trades, 0))}${tile('Holding now', t.long ? 'Yes' : 'No', t.long ? 'up' : '')}</div>
      <p style="font-size:12.5px;margin:4px 0 0">${edge == null ? '' : edge > 0 ? '<b class="up">It beat buy-and-hold on the newest 30% of the history.</b> Encouraging, not a guarantee.' : `<b class="warn">It lagged buy-and-hold on the newest 30% of the history.</b> Treat its read on ${esc(sym)} with extra caution.`} Open <span class="mono">BT</span> and pick "Compass Counsel score" to watch every trade.</p></section>`; })() : ''}
    ${r.warnings.length ? `<ul class="c-warn">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    <p class="c-data ${d.quality?.severity === 'fail' ? 'down' : d.quality?.severity === 'warn' ? 'warn' : 'muted'}">${esc(qualityLabel(d.quality))}${d.provenance ? ` · ${esc(d.provenance.provider)} (${esc(d.provenance.kind)}), adjustment: ${esc(d.provenance.adjustment)}` : ''}</p>
    ${rows.length ? `<details><summary>Strategy poll: ${r.poll.longCount} of ${r.poll.total} holding</summary>
      <table class="poll"><tr><th style="text-align:left">Strategy</th><th>Now</th><th>vs buy &amp; hold</th><th>Newest 30%</th><th>Sharpe</th><th>Worst drop</th></tr>
      ${rows.map((x) => `<tr><td style="text-align:left">${esc(x.name)}</td><td>${x.long ? '<span class="up">In</span>' : '<span class="muted">Out</span>'}</td><td class="${cls(x.edgePct)}">${x.edgePct == null ? '—' : sgn(x.edgePct, 1) + '%'}</td>
        <td><span class="edge"><span class="${cls(x.oosEdgePct)}">${x.oosEdgePct == null ? '—' : sgn(x.oosEdgePct, 1) + '%'}</span>${x.oosEdgePct == null ? '' : diverge(x.oosEdgePct / maxEdge)}</span></td><td>${x.sharpe == null ? '—' : x.sharpe.toFixed(2)}</td><td>${x.maxDDPct == null ? '—' : '−' + x.maxDDPct.toFixed(0) + '%'}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Sorted by the newest 30% of history, the honest check. Poll weights come from an earlier window (40–70% of the history): strategies that beat buy-and-hold there get full weight, the rest half, so the poll is never weighted on the data it is judged on.${r.poll.realityCheck ? ` White's Reality Check on the newest 30%: the best of ${r.poll.realityCheck.K} (${esc(r.poll.realityCheck.bestName || '')}, ${r.poll.realityCheck.bestMeanAnnual >= 0 ? '+' : '−'}${Math.abs(r.poll.realityCheck.bestMeanAnnual * 100).toFixed(1)}% a year over buy-and-hold) has p = ${r.poll.realityCheck.p.toFixed(2)}${r.poll.realityCheck.p < 0.05 ? ', unlikely to be luck alone' : ', consistent with the luck of testing many strategies'}.` : ''}</p></details>` : ''}
  </div>`;
  // Market context from the regime engine (SPY + sector breadth); filled in when ready.
  import('./regime-view.js').then((m) => m.marketRegime()).then((mr) => {
    const el = $('[data-mkt]', box);
    if (!el) return;
    el.innerHTML = mr ? `Market (SPY): <b>${esc(mr.now.label)}</b>, confidence ${Math.round(mr.now.confidence * 100)}%. Open <span class="mono">REGIME</span> for the evidence.` : 'Market regime unavailable.';
  }).catch(() => { const el = $('[data-mkt]', box); if (el) el.textContent = 'Market regime unavailable.'; });
  const planBtn = $('[data-plan]', box);
  if (planBtn) planBtn.onclick = () => import('./nav.js').then((n) => n.openCode('TRADE', sym, { side: 'buy', qty: p.shares, stop: +p.stop.toFixed(2) }));
}

/** Shares at the full per-trade risk, ignoring the stance (shown when the model itself sizes to zero). */
function fullShares(p, account) {
  const per = p.entry - p.stop;
  if (!(per > 0)) return 0;
  return Math.min(Math.floor((account * S.risk.riskPerTradePct / 100) / per), Math.floor((account * S.risk.maxPositionPct / 100) / p.entry));
}
