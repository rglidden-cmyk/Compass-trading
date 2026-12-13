// Tests for ui/motion.js: the parts that need no page (number rolling, line shapes) and the timing of tween() on a
// fake clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { numberShape, writeNumber, rollText, linePoints, sampleLine, lineFrames, tween, easeOut, easeInOut } from '../ui/motion.js';

test('numberShape: finds the numbers the site writes, with their sign, decimals and commas', () => {
  const s = numberShape('Rank 3, then 1,234.5 and −17.6% (+0.25)');
  assert.deepEqual(s.parts, ['Rank ', ', then ', ' and ', '% (', ')']);
  assert.deepEqual(s.nums, [3, 1234.5, -17.6, 0.25]);
  assert.deepEqual(s.fmts.map((f) => [f.dec, f.comma, f.plus]), [[0, false, false], [1, true, false], [1, false, false], [2, false, true]]);
  // a dash between years is not a minus sign, and a comma before a space is punctuation
  assert.deepEqual(numberShape('1996–2018').nums, [1996, 2018]);
  assert.deepEqual(numberShape('3, 4').parts, ['', ', ', '']);
  assert.deepEqual(numberShape('—').nums, []);
});

test('writeNumber: writes a number the way the original was written; zero has no sign', () => {
  const f = { dec: 2, comma: true, plus: true, minus: '−' };
  assert.equal(writeNumber(1234567.891, f), '+1,234,567.89');
  assert.equal(writeNumber(-0.5, f), '−0.50');
  assert.equal(writeNumber(-0.001, f), '0.00');
  assert.equal(writeNumber(0, { dec: 0, comma: false, plus: false, minus: '−' }), '0');
});

test('rollText: rolls each number and keeps the words; anything else jumps straight to the end', () => {
  assert.equal(rollText('−17.6%', '+3.2%', 0), '−17.6%');
  assert.equal(rollText('−17.6%', '+3.2%', 0.5), '−7.2%');
  assert.equal(rollText('−17.6%', '+3.2%', 1), '+3.2%');
  assert.equal(rollText('$1,234,567', '$987,654', 0.5), '$1,111,111');
  assert.equal(rollText('0.52 vs 0.47', '0.62 vs 0.57', 0.5), '0.57 vs 0.52');
  // the target's decimals win, so the end of the roll is the target exactly
  assert.equal(rollText('1.5', '2.25', 1 - 1e-9), '2.25');
  // different words, a different count of numbers, a date, or no change: no roll
  assert.equal(rollText('1.2 years', '1.4 days', 0.5), '1.4 days');
  assert.equal(rollText('1.2', '1.2 / 3', 0.5), '1.2 / 3');
  assert.equal(rollText('2008-01-02', '2009-01-02', 0.5), '2009-01-02');
  assert.equal(rollText('—', '1.42', 0.5), '1.42');
  assert.equal(rollText('Needs 60 days', 'Needs 60 days', 0.5), 'Needs 60 days');
});

test('linePoints and sampleLine: read path and polyline shapes, and the height anywhere along them', () => {
  assert.deepEqual(linePoints('M0 10L10 20L20 0'), [[0, 10], [10, 20], [20, 0]]);
  assert.deepEqual(linePoints('0,10 10,20 20,-5.5'), [[0, 10], [10, 20], [20, -5.5]]);
  assert.deepEqual(linePoints('M56.0 1e1L.5 2'), [[56, 10], [0.5, 2]]);
  const pts = [[0, 10], [10, 20], [20, 0]];
  assert.deepEqual(sampleLine(pts, [-5, 0, 5, 10, 15, 20, 30]), [10, 10, 15, 20, 10, 0, 0]);
});

test('lineFrames: starts on the old line, ends on the new one, across both', () => {
  const fr = lineFrames('M0 0L100 100', 'M0 100L100 0', { n: 5 });
  assert.deepEqual(fr.xs, [0, 25, 50, 75, 100]);
  assert.equal(fr.at(0), 'M0.0 0.0L25.0 25.0L50.0 50.0L75.0 75.0L100.0 100.0');
  assert.equal(fr.at(1), 'M0.0 100.0L25.0 75.0L50.0 50.0L75.0 25.0L100.0 0.0');
  assert.equal(fr.at(0.5), 'M0.0 50.0L25.0 50.0L50.0 50.0L75.0 50.0L100.0 50.0');
  assert.equal(lineFrames('0,0 10,10', '0,10 10,0', { n: 2, as: 'points' }).at(1), '0.0,10.0 10.0,0.0');
  // a line that is a single point, or nothing, cannot be bent
  assert.equal(lineFrames('M0 0', 'M0 0L1 1'), null);
});

test('easing curves start at 0, end at 1 and never go back', () => {
  for (const e of [easeOut, easeInOut]) {
    assert.equal(e(0), 0); assert.equal(e(1), 1);
    let prev = 0; for (let t = 0.01; t <= 1; t += 0.01) { const v = e(t); assert.ok(v >= prev - 1e-12, `${t}`); prev = v; }
  }
});

test('tween: k from 0 to exactly 1 on a fake clock, done once; stops when asked; jumps to the end without frames or with reduced motion', () => {
  const saved = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame, window: globalThis.window, document: globalThis.document };
  let reduce = false, queue = [];
  globalThis.window = { matchMedia: () => ({ matches: reduce }) };
  globalThis.document = { documentElement: { classList: { contains: () => false } } };
  globalThis.requestAnimationFrame = (f) => { queue.push(f); return queue.length; };
  globalThis.cancelAnimationFrame = () => { queue = []; };
  const runTo = (t) => { const q = queue; queue = []; q.forEach((f) => f(t)); };
  try {
    const ks = []; let done = 0;
    tween(100, (k) => ks.push(k), { ease: (t) => t, done: () => done++ });
    assert.deepEqual(ks, [0]);
    runTo(1000); runTo(1050); runTo(1100); runTo(1200);
    assert.deepEqual(ks, [0, 0, 0.5, 1]);
    assert.equal(done, 1); assert.equal(queue.length, 0);

    const ks2 = []; const stop = tween(100, (k) => ks2.push(k), { ease: (t) => t });
    runTo(0); runTo(30); stop(); runTo(60); runTo(200);
    assert.deepEqual(ks2, [0, 0, 0.3]);

    // A delay holds the first value (no steps while waiting), then runs the full length from where the wait ended.
    const ks5 = []; let done5 = 0;
    tween(100, (k) => ks5.push(k), { ease: (t) => t, delay: 50, done: () => done5++ });
    runTo(1000); runTo(1030); assert.deepEqual(ks5, [0]);
    runTo(1050); runTo(1100); runTo(1150);
    assert.deepEqual(ks5, [0, 0, 0.5, 1]); assert.equal(done5, 1); assert.equal(queue.length, 0);

    reduce = true; const ks3 = []; let done3 = 0;
    tween(100, (k) => ks3.push(k), { done: () => done3++ });
    assert.deepEqual(ks3, [1]); assert.equal(done3, 1);

    delete globalThis.requestAnimationFrame; reduce = false; const ks4 = [];
    tween(100, (k) => ks4.push(k));
    assert.deepEqual(ks4, [1]);
  } finally {
    Object.assign(globalThis, { requestAnimationFrame: saved.raf, cancelAnimationFrame: saved.caf, window: saved.window, document: saved.document });
    for (const k of ['requestAnimationFrame', 'cancelAnimationFrame', 'window', 'document']) if (globalThis[k] === undefined) delete globalThis[k];
  }
});
