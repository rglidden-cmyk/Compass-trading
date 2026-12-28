// What people take away from a report: true to it, in plain words, and never more certain than it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { markdown, shareText } from '../ui/summary.js';
import { sampleCsv } from '../ui/verify-samples.js';
import { verify } from '../verify.js';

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
