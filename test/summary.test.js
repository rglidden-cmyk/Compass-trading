// What people take away from a report: true to it, in plain words, and never more certain than it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { batchCsv, bpsText, failedText, markdown, shareText } from '../ui/summary.js';
import { sampleCsv } from '../ui/verify-samples.js';
import { verify, verifyBatch } from '../verify.js';

const report = (k, meta = {}) => { const s = sampleCsv(k); return verify({ csv: s.csv }, { ...s.meta, ...meta }); };

test('the copied result gives the verdict, its first reason, what it rests on and where it came from', () => {
  for (const k of ['honest', 'overfit', 'peek', 'martingale']) {
    const rep = report(k), lines = shareText(rep, { simulated: true, url: 'https://example.test' }).split('\n');
    assert.equal(lines.length, 4, k);
    assert.ok(lines[0].includes('(simulated example): ' + rep.verdict.label), lines[0]);
    assert.equal((lines[0].match(/simulated/g) || []).length, 1, 'said once');
    assert.equal(lines[0].includes('skill score'), rep.verdict.key !== 'data', 'a score that describes an error is not passed on');
    assert.equal(lines[1], rep.reasons[0]);
    assert.match(lines[2], rep.meta.trials > 1 ? /as the best of \d+ versions/ : /as the only version tried/);
    assert.equal(lines[3], 'Checked with Compass: https://example.test');
  }
  assert.ok(shareText(report('honest')).startsWith('Steady edge (simulated example): '), 'a simulated name keeps its mark');
  assert.ok(!shareText(report('honest', { name: 'Mine' })).includes('simulated'));
});

test('the saved summary is in words, with nothing left empty', () => {
  const one = markdown(report('martingale')), many = markdown(report('overfit'));
  assert.match(one, /, 1 version tried\./); assert.match(many, /, 40 versions tried\./);
  assert.match(one, /No date given for when tuning stopped/); assert.match(markdown(report('honest')), /Tuning stopped on 7 Oct 2020/);
  assert.match(many, /skill score \*\*\d+\/100/); assert.doesNotMatch(markdown(report('peek')), /score/i, 'no score with a problem in the data, and no advice to ignore one');
  assert.match(many, /overfitted \(PBO\): \d+%/);
  for (const k of ['martingale', 'overfit', 'peek']) assert.ok(markdown(report(k)).includes(`\n${report(k).verdict.blurb}\n`), `${k}: says what the verdict means`);
  for (const t of [one, many, shareText(report('peek')), shareText(report('overfit'))]) assert.doesNotMatch(t, /\d{4}-\d\d-\d\d/, 'dates as people write them');
  for (const t of [one, many]) assert.doesNotMatch(t, /n\/a|undefined|null|NaN|warning:|critical:|holdout/, t);
});

test('the screening CSV opens correctly in a spreadsheet: every row has every column, plain numbers, no formulas', () => {
  const row = (id, stats, extra = {}) => ({ id, report: { stats, verdict: { label: 'Promising' }, score: { score: 70 }, id: 'cv-1', ...extra }, screen: { pass: true, failed: [] } });
  const csv = batchCsv([row('big', { totalReturn: 12345.678, reportedSharpe: -1.5, profitFactor: 2000 }), row('=1+2', {}), row('-2x gold', {}), row('a, "b"', null)]);
  assert.equal(csv[0], '\uFEFF');
  const cells = csv.slice(1).split('\n').map((l) => l.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g).slice(0, l.endsWith(',') ? undefined : 17).map((c) => c.replace(/,$/, '')));
  for (const c of cells) assert.equal(c.length, 17, c.join('|'));
  assert.equal(cells[1][2], '12345.6780'); assert.equal(cells[1][3], '-1.500'); assert.equal(cells[1][6], '2000.000');
  assert.deepEqual(cells.slice(2).map((c) => c[0]), [`"'=1+2"`, `"'-2x gold"`, '"a, ""b"""']);
  assert.deepEqual(cells[4].slice(1, 9), Array(8).fill(''));
  assert.doesNotMatch(csv, /—/);
});

test('the saved summary gives the yearly figure with its range, small costs, and the simulated mark', () => {
  const t = markdown(report('honest'));
  assert.match(t, /- Lead over the benchmark a year after tuning stopped: -?[\d.]+% \(95% range: -?[\d.]+% to -?[\d.]+%\)/);
  const csv = sampleCsv('honest').csv.split('\n').map((l) => l.split(',').slice(0, 2).join()).join('\n'), alone = verify({ csv }, { name: 'Mine', trials: 1 });
  assert.match(markdown(alone), /- Return a year after tuning stopped: -?[\d.]+% \(95% range/);
  assert.match(markdown(alone, { simulated: true }), /^# Compass Verify: Mine \(simulated\)\n/); assert.doesNotMatch(markdown(alone), /simulated/);
  assert.equal(markdown(report('honest'), { simulated: true }).match(/\(simulated\)/g).length, 1, 'said once');
  assert.deepEqual([0.04, 0.43, 5.26, 42.4, 1500].map(bpsText), ['under 0.1 bps', '0.4 bps', '5.3 bps', '42 bps', 'over 1,000 bps']);
});

test('the screening CSV says why a file could not be checked, and gives it no score', () => {
  const D = Array.from({ length: 20 }, (_, i) => `2024-01-${String(i + 1).padStart(2, '0')},0.0${1 + (i % 3)}`), rows = verifyBatch([{ id: 'short', csv: 'date,strategy\n' + D.join('\n') }]).rows;
  const line = batchCsv(rows).split('\n')[1];
  assert.match(line, /Data problem,,/); assert.match(line, /"Could not be verified: Only 20 daily returns; need at least 60\."/);
  assert.equal(failedText({ report: { ok: true }, screen: { failed: ['a', 'b'] } }), 'a; b');
});
