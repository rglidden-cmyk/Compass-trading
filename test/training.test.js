import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE, gradeQuiz, newTraining, levelFor, recordQuiz, recordPractice, recordDrill, nextWeek, weekDone,
  rng, positionSize, sizingQuestion, checkSizing, expectancy, expectancyQuestion, trendLabel, trendQuestion,
} from '../training.js';
import { parseCommand, CODES } from '../core.js';
import { SCENARIOS } from '../scenarios.js';
import { STRATEGIES } from '../strategies.js';

test('course: 12 weeks, each with 3 sections, a valid 3-question quiz and a working practice link', () => {
  assert.equal(COURSE.length, 12);
  for (const w of COURSE) {
    assert.ok(w.title && w.goal && w.sections.length >= 3);
    assert.equal(w.quiz.length, 3);
    for (const q of w.quiz) { assert.ok(q.a >= 0 && q.a < q.o.length && q.why, q.q); }
    assert.ok(CODES[w.practice.code], w.practice.code);
    if (w.practice.scenario) assert.ok(SCENARIOS.find((s) => s.id === w.practice.scenario));
    if (w.practice.strategy) assert.ok(STRATEGIES[w.practice.strategy]);
  }
});

test('quiz grading, XP awarded once, levels', () => {
  const t = newTraining();
  const right = COURSE[0].quiz.map((q) => q.a);
  assert.deepEqual(gradeQuiz(0, [right[0], right[1], 99]), { right: 2, total: 3, passed: true });
  assert.equal(gradeQuiz(0, [99, 99, right[2]]).passed, false);
  assert.equal(recordQuiz(t, 0, gradeQuiz(0, right)), 150);
  assert.equal(recordQuiz(t, 0, gradeQuiz(0, right)), 0, 'no double XP');
  assert.equal(recordPractice(t, 0), 50);
  assert.equal(recordPractice(t, 0), 0);
  assert.ok(weekDone(t, 0));
  assert.equal(nextWeek(t), 1);
  assert.equal(levelFor(t.xp).name, 'Apprentice');
  assert.equal(levelFor(0).name, 'Rookie');
  assert.equal(levelFor(5000).name, 'Master');
  assert.equal(recordDrill(t, 'sizing', true), 10);
  recordDrill(t, 'sizing', false);
  assert.deepEqual(t.drills.sizing, { n: 2, right: 1, streak: 0, best: 1 });
});

test('position sizing matches the 1% rule and caps at the account', () => {
  assert.equal(positionSize({ account: 100000, riskPct: 1, entry: 50, stop: 48 }).shares, 500);
  assert.equal(positionSize({ account: 50000, riskPct: 1, entry: 40, stop: 38 }).shares, 250);
  const capped = positionSize({ account: 10000, riskPct: 2, entry: 100, stop: 99.9 });
  assert.ok(capped.capped && capped.shares === 100);
  assert.equal(positionSize({ account: 1000, riskPct: 1, entry: 10, stop: 10 }).shares, 0);
  const r = rng(7);
  for (let i = 0; i < 50; i++) {
    const q = sizingQuestion(r);
    assert.ok(q.stop < q.entry && q.answer.shares > 0);
    assert.ok(checkSizing(q, q.answer.shares));
    assert.ok(!checkSizing(q, q.answer.shares * 2 + 5));
  }
});

test('expectancy drill never asks near-zero cases and the answer matches the math', () => {
  assert.ok(Math.abs(expectancy(0.4, 2.5, 1) - 0.4) < 1e-9);
  const r = rng(3);
  for (let i = 0; i < 100; i++) {
    const q = expectancyQuestion(r);
    assert.ok(Math.abs(q.e) >= 0.05);
    assert.equal(q.answer, expectancy(q.winRate, q.avgWin, 1) > 0 ? 'pos' : 'neg');
  }
});

test('trend labels: clean up, down and flat series', () => {
  const mk = (f) => Array.from({ length: 80 }, (_, i) => { const c = f(i); return { t: `2024-01-${i}`, o: c, h: c * 1.01, l: c * 0.99, c }; });
  const wobble = (i) => (i % 2 ? 1.005 : 0.995);
  assert.equal(trendLabel(mk((i) => 100 * 1.004 ** i * wobble(i)), 79), 'up');
  assert.equal(trendLabel(mk((i) => 100 * 0.996 ** i * wobble(i)), 79), 'down');
  assert.equal(trendLabel(mk((i) => 100 * wobble(i)), 79), 'range');
  const q = trendQuestion(rng(1), mk((i) => 100 * 1.004 ** i * wobble(i)));
  assert.equal(q.window.length, 60);
  assert.equal(q.label, 'up');
});

test('parser routes drill and training words to DRILL', () => {
  assert.equal(parseCommand('drill').code, 'DRILL');
  assert.equal(parseCommand('position size').code, 'DRILL');
  assert.equal(parseCommand('DRILL').code, 'DRILL');
  assert.equal(parseCommand('learn').code, 'LEARN');
});
