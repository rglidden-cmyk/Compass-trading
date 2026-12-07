// The US market calendar (calendar.js): the exchange's rules must reproduce its published holiday table, and the
// paper record's "days not booked yet" count must skip weekends and holidays and give a booking time to run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLIDAY_NAMES, EARLY_CLOSE, nyseHolidays, isTradingDay, closedReason, nextOpenDay, missedSessions } from '../calendar.js';

test('calendar: the NYSE rules reproduce the official 2025-2027 holidays and early closes', () => {
  for (const y of [2025, 2026, 2027]) {
    const ruled = nyseHolidays(y);
    const official = Object.entries(HOLIDAY_NAMES).filter(([d]) => d.startsWith(String(y)));
    assert.deepEqual(Object.keys(ruled.holidays).sort(), official.map(([d]) => d).sort(), `${y} holidays`);
    assert.deepEqual(ruled.early.sort(), [...EARLY_CLOSE].filter((d) => d.startsWith(String(y))).sort(), `${y} early closes`);
  }
});

test('calendar: weekends and holidays are closed, with a reason and the next open day', () => {
  assert.equal(closedReason('2026-12-05'), 'Saturday');
  assert.equal(closedReason('2026-12-25'), 'Christmas Day');
  assert.equal(isTradingDay('2026-12-07'), true);
  assert.equal(nextOpenDay('2026-12-25'), '2026-12-28');
  assert.equal(closedReason('2012-10-29'), 'Hurricane Sandy', 'one-off closures outside the table');
});

test('calendar: missedSessions counts trading days a daily record should already hold', () => {
  const at = (iso) => new Date(iso);
  // Booked Thursday 3 Dec 2026. Monday 17:50 New York: Friday is missing; Monday's booking may not have run yet.
  assert.deepEqual(missedSessions('2026-12-03', at('2026-12-07T22:50:00Z')), ['2026-12-04']);
  // Monday 21:30 New York, past the close plus five hours: Monday counts too.
  assert.deepEqual(missedSessions('2026-12-03', at('2026-12-08T02:30:00Z')), ['2026-12-04', '2026-12-07']);
  assert.deepEqual(missedSessions('2026-12-04', at('2026-12-07T20:00:00Z')), [], 'up to date');
  // Christmas (Friday) and the weekend never count.
  assert.deepEqual(missedSessions('2026-12-24', at('2026-12-28T15:00:00Z')), []);
  // An early close (13:00) is due five hours later, at 18:00 New York.
  assert.deepEqual(missedSessions('2026-11-25', at('2026-11-27T22:59:00Z')), []);
  assert.deepEqual(missedSessions('2026-11-25', at('2026-11-27T23:00:00Z')), ['2026-11-27']);
  assert.deepEqual(missedSessions(null), []);
});
