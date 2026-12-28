// A report in words, to take away: a few lines to paste into a message, or the whole report as Markdown.
import { num, pct, luckPct, longDay, plainDays } from './fmt.js';
import { unitOf } from './robust.js';
import { tradesMarkdown } from './trades-view.js';

const versions = (n) => `${n.toLocaleString('en-US')} version${n === 1 ? '' : 's'}`;

/**
 * The answer in a few lines. It says what the verdict rests on (the period and the number of versions), so it can't be
 * read as more than it is, and is marked when the returns are a simulated sample.
 */
export function shareText(rep, { simulated = false, url = '' } = {}) {
  const m = rep.meta, mark = /\s*\(simulated\)$/i, name = m.name.replace(mark, ''), made = simulated || mark.test(m.name), data = rep.verdict.key === 'data';
  return [`${name}${made ? ' (simulated example)' : ''}: ${rep.verdict.label}${data ? '' : `, skill score ${rep.score.score} of 100`}`, plainDays(rep.reasons[0] || rep.verdict.blurb),
    `${longDay(m.from)} to ${longDay(m.to)}, judged ${m.trials > 1 ? `as the best of ${versions(m.trials)}` : 'as the only version tried'}.`,
    `Checked with Compass${url ? `: ${url}` : ''}`].join('\n');
}

/** The whole report as Markdown. */
export function markdown(rep) {
  const s = rep.stats, m = rep.meta, sound = rep.verdict.key !== 'data'; // faulty returns: no odds, costs or replays
  return [`# Compass Verify: ${m.name}`, '', `**${rep.verdict.label}**${rep.verdict.key === 'data' ? '' : `, skill score **${rep.score.score}/100**`} (report \`${rep.id}\`, ${rep.engine})`, '', rep.verdict.blurb, '',
    `${longDay(m.from)} to ${longDay(m.to)}, ${m.returns.toLocaleString('en-US')} ${m.frequency} returns, ${versions(m.trials)} tried. ${m.holdoutDeclared ? `Tuning stopped on ${longDay(m.holdoutStart)}` : `No date given for when tuning stopped, so everything from ${longDay(m.holdoutStart)} was treated as unseen`}.`, '',
    '## Why', ...rep.reasons.map((x) => `- ${plainDays(x)}`), '', ...(rep.flags.length ? ['## Warnings', ...rep.flags.map((f) => `- ${f.level === 'critical' ? 'Problem' : 'Check'}: ${plainDays(f.text)}`), ''] : []),
    '## Key numbers', `- Sharpe (return for the risk taken), before and after tuning stopped: ${num(s.inSampleSharpe)}, ${num(s.oosSharpe)}`, ...(sound ? [`- Luck check (Deflated Sharpe): ${luckPct(s.dsr)}, needs 95%`] : []), ...(s.pbo == null || !sound ? [] : [`- Chance the best version was overfitted (PBO): ${pct(s.pbo, 0)}`]), `- Worst fall from a high: ${pct(s.fullMaxDrawdown)}${s.benchMaxDrawdown == null ? '' : `, benchmark ${pct(s.benchMaxDrawdown)}`}`,
    ...(s.costRoom?.bps && sound ? [`- Cost per side that would erase the return: about ${Math.round(s.costRoom.bps)} bps`] : []),
    ...(s.concentration?.toErase != null && sound ? [`- Without its best ${s.concentration.toErase} ${unitOf(m.frequency)}s of ${s.concentration.active}, the whole gain is gone${s.concentration.even == null ? '' : ` (evenly spread returns: about ${s.concentration.even})`}`] : []),
    ...(s.drawdowns && sound ? [`- Worst drawdown in ${s.drawdowns.replays} replays: middle ${pct(s.drawdowns.median)}, 9 in 10 between ${pct(s.drawdowns.low)} and ${pct(s.drawdowns.high)}`] : []), '',
    ...(s.trades ? [...tradesMarkdown(s.trades), ''] : []),
    '## What to do next', ...(rep.steps.length ? rep.steps.filter((x) => x.id !== 'ignore').map((x, i) => `${i + 1}. ${plainDays(x.text)}`) : ['Keep tracking it forward.']), '', `_${rep.disclaimer}_`, ''].join('\n');
}
