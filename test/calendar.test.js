import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLIDAY_NAMES, EARLY_CLOSE, nyseHolidays, closedReason, isTradingDay, nextOpenDay, randomTradingDay, replayDateProblem, sessionCloseMinutes, isEarlyClose } from '../calendar.js';
import { rng } from '../training.js';

test('the NYSE rules reproduce the official 2025-2027 calendar exactly', () => {
  for (const y of [2025, 2026, 2027]) {
    const r = nyseHolidays(y);
    const official = Object.keys(HOLIDAY_NAMES).filter((d) => d.startsWith(String(y))).sort();
    assert.deepEqual(Object.keys(r.holidays).sort(), official, `holidays ${y}`);
    assert.deepEqual(r.early.sort(), [...EARLY_CLOSE].filter((d) => d.startsWith(String(y))).sort(), `early closes ${y}`);
  }
});

test('rules handle other years: observance, Juneteenth start, no make-up for a Saturday New Year', () => {
  const h24 = nyseHolidays(2024);
  assert.equal(h24.holidays['2024-03-29'], 'Good Friday');
  assert.deepEqual(h24.early.sort(), ['2024-07-03', '2024-11-29', '2024-12-24']);
  assert.equal(nyseHolidays(2021).holidays['2021-06-18'], undefined, 'Juneteenth starts in 2022');
  assert.equal(nyseHolidays(2022).holidays['2022-06-20'], 'Juneteenth (observed)');
  assert.equal(nyseHolidays(2021).holidays['2021-12-31'], undefined, 'New Year 2022 fell on a Saturday: no Friday close');
  assert.equal(nyseHolidays(2020).holidays['2020-07-03'], 'Independence Day (observed)');
  assert.deepEqual(nyseHolidays(2020).early, ['2020-11-27', '2020-12-24'], 'no July early close when July 3 is the holiday');
  assert.match(closedReason('2018-12-05'), /Bush/);
});

test('closed reasons, next open day and early-close session ends', () => {
  assert.equal(closedReason('2025-07-04'), 'Independence Day');
  assert.equal(closedReason('2026-11-28'), 'Saturday');
  assert.equal(closedReason('2026-11-30'), null);
  assert.equal(nextOpenDay('2025-07-04'), '2025-07-07', 'Friday holiday, then a weekend');
  assert.equal(nextOpenDay('2026-11-30'), '2026-11-30', 'an open day is its own next open day');
  assert.equal(nextOpenDay('2025-04-18', new Set(['2025-04-21'])), '2025-04-22', 'extra closures are respected');
  assert.equal(sessionCloseMinutes('2026-11-27'), 780);
  assert.equal(sessionCloseMinutes('2026-11-30'), 960);
  assert.ok(isEarlyClose('2024-07-03'));
});

test('every famous Replay scenario starts on a trading day', async () => {
  const { SCENARIOS } = await import('../scenarios.js');
  for (const s of SCENARIOS) assert.ok(isTradingDay(s.start), `${s.id} ${s.start}`);
});

test('replay date picker: random days are always open, holidays get a helpful message', () => {
  const r = rng(7);
  for (let i = 0; i < 500; i++) assert.ok(isTradingDay(randomTradingDay(r, '2015-01-01', '2026-11-27')));
  assert.equal(replayDateProblem('2026-11-30'), null);
  const p = replayDateProblem('2026-11-26');
  assert.equal(p.why, 'Thanksgiving Day');
  assert.equal(p.next, '2026-11-27');
  assert.match(p.message, /Thanksgiving Day.*next open day was 2026-11-27/);
  assert.match(replayDateProblem('2026-11-29').message, /a Sunday/);
});
