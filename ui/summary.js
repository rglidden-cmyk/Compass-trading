// A report in words, to take away: a few lines to paste into a message, or the whole report as Markdown.
import { num, pct } from './fmt.js';
import { tradesMarkdown } from './trades-view.js';

const versions = (n) => `${n.toLocaleString('en-US')} version${n === 1 ? '' : 's'}`;

/**
 * The answer in a few lines. It says what the verdict rests on (the period and the number of versions), so it can't be
 * read as more than it is, and is marked when the returns are a simulated sample.
 */
export function shareText(rep, { simulated = false, url = '' } = {}) {
  const m = rep.meta, mark = /\s*\(simulated\)$/i, name = m.name.replace(mark, ''), made = simulated || mark.test(m.name), data = rep.verdict.key === 'data';
  return [`${name}${made ? ' (simulated example)' : ''}: ${rep.verdict.label}${data ? '' : `, skill score ${rep.score.score} of 100`}`, rep.reasons[0] || rep.verdict.blurb,
    `${m.from} to ${m.to}, judged ${m.trials > 1 ? `as the best of ${versions(m.trials)}` : 'as the only version tried'}.`,
    `Checked with Compass${url ? `: ${url}` : ''}`].join('\n');
}

/** A cost per side in words, as the report and the saved summary both give it: small ones keep a decimal, so 0.4 is never "0". */
export const bpsText = (x) => (x >= 1000 ? 'over 1,000 bps' : `${x >= 10 ? Math.round(x) : x < 0.1 ? 'under 0.1' : x.toFixed(1)} bps`);

/** The whole report as Markdown, marked when the returns are a simulated sample, whatever name it was given. */
export function markdown(rep, { simulated = false } = {}) {
  const s = rep.stats, m = rep.meta, mark = simulated && !/\(simulated\)$/i.test(m.name) ? ' (simulated)' : '';
  return [`# Compass Verify: ${m.name}${mark}`, '', `**${rep.verdict.label}**, skill score **${rep.score.score}/100** (report \`${rep.id}\`, ${rep.engine})`, '',
    `${m.from} → ${m.to}, ${m.returns} ${m.frequency} returns, ${versions(m.trials)} tried. ${m.holdoutDeclared ? `Tuning stopped on ${m.holdoutStart}` : `No date given for when tuning stopped, so everything from ${m.holdoutStart} was treated as unseen`}.`, '',
    '## Why', ...rep.reasons.map((x) => `- ${x}`), '', ...(rep.flags.length ? ['## Warnings', ...rep.flags.map((f) => `- ${f.level === 'critical' ? 'Problem' : 'Check'}: ${f.text}`), ''] : []),
    '## Key numbers', `- Sharpe (return for the risk taken), before and after tuning stopped: ${num(s.inSampleSharpe)}, ${num(s.oosSharpe)}`,
    `- ${m.benchmark ? 'Lead over the benchmark' : 'Return'} a year after tuning stopped: ${pct(s.excessAnnual)}${Number.isFinite(s.excessCI?.lo) ? ` (95% range: ${pct(s.excessCI.lo)} to ${pct(s.excessCI.hi)})` : ''}`, `- Luck check (Deflated Sharpe): ${pct(s.dsr, 0)}, needs 95%`, ...(s.pbo == null ? [] : [`- Chance the best version was overfitted (PBO): ${pct(s.pbo, 0)}`]), `- Worst fall from a high: ${pct(s.fullMaxDrawdown)}`,
    ...(s.costRoom?.bps ? [`- Cost per side that would erase the return: ${bpsText(s.costRoom.bps)}`] : []),
    ...(s.concentration?.toErase != null ? [`- Best periods needed to erase the gain: ${s.concentration.toErase} of ${s.concentration.active}${s.concentration.even == null ? '' : ` (evenly spread returns: about ${s.concentration.even})`}`] : []),
    ...(s.drawdowns ? [`- Worst drawdown in ${s.drawdowns.replays} replays: middle ${pct(s.drawdowns.median)}, 9 in 10 between ${pct(s.drawdowns.low)} and ${pct(s.drawdowns.high)}`] : []), '',
    ...(s.trades ? [...tradesMarkdown(s.trades), ''] : []),
    '## What to do next', ...(rep.steps.length ? rep.steps.map((x, i) => `${i + 1}. ${x.text}`) : ['Keep tracking it forward.']), '', `_${rep.disclaimer}_`, ''].join('\n');
}

/** Every reason a strategy failed the screen, in full. For a file that could not be read, what was wrong with it. */
export const failedText = ({ report, screen }) => (report.ok === false && report.errors?.length ? [`Could not be verified: ${report.errors.join(' ')}`] : screen.failed).join('; ');

/**
 * The screening table as a CSV a spreadsheet opens correctly: plain numbers (no thousands commas, which would push every later
 * column along), empty cells where there is no figure, and a mark that says the text is UTF-8. A name that starts like a
 * formula ("=1+2", "-2x gold") gets a leading apostrophe, so the spreadsheet shows it instead of working it out.
 */
export function batchCsv(rows) {
  const text = (x) => { const s = String(x ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const n = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '');
  const head = 'strategy,account_size,total_return,sharpe,sortino,max_drawdown,profit_factor,trades,luck_adjusted_sharpe,verdict,score,oos_sharpe,deflated_sharpe,challenge_pass,pass,failed_rules,report_id';
  return '\uFEFF' + [head, ...rows.map(({ id, report, screen }) => {
    const s = report.stats || {}, ft = report.fromTrades;
    return [text(id), ft?.accountSize ?? '', n(s.totalReturn, 4), n(s.reportedSharpe, 3), n(s.sortino, 3), n(s.fullMaxDrawdown, 3), n(s.profitFactor, 3), ft?.trades ?? '',
      n(s.haircut?.sharpe, 3), report.verdict.label, report.ok === false ? '' : report.score.score, n(s.oosSharpe, 3), n(s.dsr, 3), n(s.challenge?.pass, 3), screen.pass, text(failedText({ report, screen })), report.id || ''].join(',');
  })].join('\n');
}
