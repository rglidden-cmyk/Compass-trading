// Certificate page: /report.html?t=<signed token>. The server checks the HMAC signature (GET /api/verify?card=) and
// returns the summary; an unsigned or altered token is shown as NOT verified. Everything shown is escaped.
import { mountPlain } from './plain.js';
mountPlain();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pc = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const nf = (x) => Number(x).toFixed(2);
const day = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(`${d}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : String(d ?? ''));
const TONE = { verified: 'good', promising: 'ok', unproven: 'neutral', under: 'bad', overfit: 'bad', data: 'bad' };
const FLAG = { 'sharpe-too-high': 'Sharpe implausibly high', 'sharpe-high': 'Sharpe unusually high', 'win-rate': 'Win rate implausibly high', 'win-rate-high': 'Win rate unusually high', autocorr: 'Smoothed returns', gaps: 'Gaps in the data', blanks: 'Missing figures', 'missing-rows': 'Missing rows', 'benchmark-units': 'Benchmark units', 'same-day': 'Look-ahead', extreme: 'Extreme returns', 'drawdown-shallow': 'Drawdown too shallow', pennies: 'Martingale-style tail risk' };

/** What the verdict means, for someone who was sent the link and did not run the check. */
function says(s) {
  const high = s.score >= 60; // a high score beside a verdict that is not good needs a word
  return ({
    verified: 'It stayed ahead after tuning stopped, by more than luck would explain, counting every version tried.',
    promising: 'It stayed ahead after tuning stopped, but not yet by enough to call it proven.',
    unproven: `There is not enough evidence either way${high ? `, even with a score of ${s.score}` : ''}. It could be skill, and it could be luck.`,
    overfit: `It looks fitted to the past, not like a real edge.${high ? ' That outweighs the score.' : ''}`,
    under: `After tuning stopped, it did worse than the benchmark.${high ? ' That outweighs the score.' : ''}`,
    data: 'Something is wrong with these returns. Until it is fixed, no verdict means anything.',
  })[s.verdict] || '';
}
/** The figures, in the words the report uses. One that was not measured is left out. */
function facts(s) {
  const has = (x) => x != null, tries = s.trials > 1 && has(s.haircutSharpe);
  return [
    ['Period', `${day(s.from)} to ${day(s.to)}, ${s.frequency}`],
    ['Results', s.live ? 'Live or forward-tracked' : 'Backtest'],
    ['Versions tried', s.trials],
    ['Stopped tuning on', s.holdoutDeclared ? day(s.holdoutStart) : 'Not given'],
    has(s.sharpe) && ['Sharpe (return for the risk taken)', tries ? `${nf(s.sharpe)}, or ${nf(s.haircutSharpe)} after ${s.trials} tries` : nf(s.sharpe)],
    has(s.oosSharpe) && [s.holdoutDeclared ? 'Sharpe after tuning stopped' : `Sharpe from ${esc(day(s.holdoutStart))}, treated as unseen`, nf(s.oosSharpe)],
    has(s.dsr) && ['Luck check (Deflated Sharpe)', pc(s.dsr)],
    has(s.pbo) && ['Chance it was overfitted', pc(s.pbo)],
    has(s.maxDD) && ['Worst fall', pc(s.maxDD, 1)],
    has(s.challengePass) && ['Typical prop-firm challenge', `Passed in ${pc(s.challengePass)} of replays`],
  ].filter(Boolean);
}

// Empty and broken links: a blank certificate, what a real one holds, and the way to make one.
function empty(title, why, broken = false) {
  return `<section class="cert-empty${broken ? ' broken' : ''}" aria-labelledby="ceT">
    <div class="ce-paper" aria-hidden="true">
      <i class="ce-line w70"></i><i class="ce-line w40"></i>
      <div class="ce-rows"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <svg class="ce-seal" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle cx="32" cy="32" r="20" class="r2"/><path d="M32 14 36 32H28Z" class="n"/><path d="M32 50 28 32h8Z" class="s"/><circle cx="32" cy="32" r="2.5" class="pin"/></svg>
      <span class="ce-stamp">${broken ? 'Unreadable' : 'Blank'}</span>
    </div>
    <div class="ce-text">
      <h1 id="ceT">${esc(title)}</h1>
      <p>${esc(why)}</p>
      <ol class="ce-steps">
        <li><b>Check a strategy</b><span>on the Compass page. Your file stays in your browser.</span></li>
        <li><b>Ask for a certificate</b><span>once the report is ready. The server signs the summary.</span></li>
        <li><b>Share the link</b><span>Anyone can open it here; if a number is edited, the signature fails.</span></li>
      </ol>
      <p class="ce-act"><a class="btn primary" href="/">Check a strategy</a></p>
    </div>
  </section>`;
}

async function main() {
  const el = document.getElementById('cert');
  const t = new URLSearchParams(location.search).get('t');
  if (!t) { el.innerHTML = empty('No certificate in this link', 'A certificate link carries a signed result in its address. This one has none, so there is nothing to check.'); return; }
  let body;
  try { const r = await fetch(`/api/verify?card=${encodeURIComponent(t)}`); body = await r.json(); if (!r.ok) throw new Error(body.error); } catch { el.innerHTML = empty('This certificate could not be read', 'The link may be cut short or changed. Ask whoever sent it for the full link, or check the strategy yourself.', true); return; }
  const s = body.summary, ok = body.signed;
  const tone = ok ? TONE[s.verdict] || 'neutral' : 'bad';
  document.title = `${ok ? `${s.name || 'Strategy'}: ${s.label}` : 'Not verified'} · Certificate · Compass`;
  el.innerHTML = `
  <div class="cert t-${tone}${ok ? '' : ' cert-bad'}">
    ${ok ? `<svg class="cert-seal" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><circle cx="32" cy="32" r="22" class="r2"/><path d="M32 2v5M32 57v5M2 32h5M57 32h5" class="tk"/><path d="M32 14 36 32H28Z" class="n"/><path d="M32 50 28 32h8Z" class="s"/><circle cx="32" cy="32" r="2.5" class="pin"/></svg>` : ''}
    <div class="cert-sig">${ok ? '<span class="pass">✓ Signature valid</span> · issued by this Compass server' : '<span class="fail">✗ NOT verified</span> · the signature is missing or does not match, so these numbers may have been edited'}</div>
    <h1 class="cert-name">${esc(s.name || 'Strategy')}</h1>
    <p class="cert-verdict t-${tone}"><span class="vlabel">${esc(ok ? s.label : 'Not verified')}</span>${ok ? ` <span class="num cert-score">${esc(s.score)}<small>/100</small></span>` : ''}</p>
    ${ok ? `<p class="cert-says">${esc(says(s))}</p>` : ''}
    <dl class="cert-grid">${facts(s).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${Array.isArray(s.flags) && s.flags.length ? `<p class="cert-flags">Warnings: ${s.flags.map((f) => `<span class="pill bad">${esc(FLAG[f] || f)}</span>`).join(' ')}</p>` : '<p class="muted">No problems found in the data.</p>'}
    <p class="muted small-note">Report <code>${esc(s.id)}</code> · engine ${esc(s.engine)}${s.issued ? ` · issued ${esc(day(s.issued))}` : ''}</p>
    <p class="muted small-note">${esc(body.disclaimer)}</p>
  </div>
  <p class="cert-act"><a class="btn ghost" href="/">Check your own strategy</a> <button type="button" class="btn ghost" id="certPrint">Print or save as PDF</button></p>`;
  document.getElementById('certPrint').addEventListener('click', () => window.print());
}
main();
