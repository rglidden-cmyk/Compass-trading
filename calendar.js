// US market calendar: NYSE holidays, early closes and the New York session clock. Pure: no DOM.
// Sources: https://www.nyse.com/trade/hours-calendars and ICE's "NYSE Group Announces 2026, 2027 and 2028 Holiday
// and Early Closings Calendar" (ir.theice.com), checked 2026-11-30. 2025 includes the 2025-01-09 national day of mourning.
// The table below is the official list for 2025-2027. Other years use nyseHolidays(), which applies NYSE Rule 7.2's
// holiday and weekend-observance rules; a unit test proves the rules reproduce the official table.

export const HOLIDAY_NAMES = {
  '2025-01-01': "New Year's Day", '2025-01-09': 'National Day of Mourning for President Carter', '2025-01-20': 'Martin Luther King Jr. Day',
  '2025-02-17': "Washington's Birthday", '2025-04-18': 'Good Friday', '2025-05-26': 'Memorial Day', '2025-06-19': 'Juneteenth',
  '2025-07-04': 'Independence Day', '2025-09-01': 'Labor Day', '2025-11-27': 'Thanksgiving Day', '2025-12-25': 'Christmas Day',
  '2026-01-01': "New Year's Day", '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': "Washington's Birthday",
  '2026-04-03': 'Good Friday', '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day (observed)',
  '2026-09-07': 'Labor Day', '2026-11-26': 'Thanksgiving Day', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': "Washington's Birthday",
  '2027-03-26': 'Good Friday', '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth (observed)', '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving Day', '2027-12-24': 'Christmas Day (observed)',
};
export const HOLIDAYS = new Set(Object.keys(HOLIDAY_NAMES));
export const EARLY_CLOSE = new Set(['2025-07-03', '2025-11-28', '2025-12-24', '2026-11-27', '2026-12-24', '2027-11-26']);

// One-off closures outside the regular rules (national days of mourning, Hurricane Sandy).
const SPECIAL_CLOSURES = {
  '2007-01-02': 'National Day of Mourning for President Ford', '2012-10-29': 'Hurricane Sandy', '2012-10-30': 'Hurricane Sandy',
  '2018-12-05': 'National Day of Mourning for President George H.W. Bush', '2025-01-09': 'National Day of Mourning for President Carter',
};

const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const dow = (s) => new Date(s + 'T12:00:00Z').getUTCDay();
const addDays = (s, n) => new Date(Date.parse(s + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/** The n-th weekday (0 Sun .. 6 Sat) of a month; n = -1 means the last one. */
function nthWeekday(y, m, wd, n) {
  if (n < 0) { let d = new Date(Date.UTC(y, m, 0)); while (d.getUTCDay() !== wd) d = new Date(d - 86400000); return d.toISOString().slice(0, 10); }
  let d = 1; while (new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== wd) d++;
  return iso(y, m, d + 7 * (n - 1));
}
/** Easter Sunday (Gregorian, anonymous algorithm). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return iso(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
/** Saturday holidays close the Friday before, Sunday holidays the Monday after. New Year's on a Saturday is not made up. */
const observe = (s, isNewYear = false) => (dow(s) === 6 ? (isNewYear ? null : addDays(s, -1)) : dow(s) === 0 ? addDays(s, 1) : s);

/** NYSE full-day holidays and 1:00 pm early closes for any year, from the exchange's rules. Returns { holidays: {date: name}, early: [dates] }. */
export function nyseHolidays(y) {
  const h = {};
  const put = (s, name, ny) => { const o = observe(s, ny); if (o) h[o] = o === s ? name : `${name} (observed)`; };
  put(iso(y, 1, 1), "New Year's Day", true);
  h[nthWeekday(y, 1, 1, 3)] = 'Martin Luther King Jr. Day';
  h[nthWeekday(y, 2, 1, 3)] = "Washington's Birthday";
  h[addDays(easter(y), -2)] = 'Good Friday';
  h[nthWeekday(y, 5, 1, -1)] = 'Memorial Day';
  if (y >= 2022) put(iso(y, 6, 19), 'Juneteenth');
  put(iso(y, 7, 4), 'Independence Day');
  h[nthWeekday(y, 9, 1, 1)] = 'Labor Day';
  const thanks = nthWeekday(y, 11, 4, 4);
  h[thanks] = 'Thanksgiving Day';
  put(iso(y, 12, 25), 'Christmas Day');
  for (const [d, n] of Object.entries(SPECIAL_CLOSURES)) if (d.startsWith(String(y))) h[d] = n;
  const trading = (s) => dow(s) % 6 !== 0 && !h[s];
  const early = [iso(y, 7, 3), addDays(thanks, 1), iso(y, 12, 24)].filter(trading);
  return { holidays: h, early };
}

const yearCache = new Map();
function calendarFor(day) {
  const y = Number(day.slice(0, 4));
  if (y >= 2025 && y <= 2027) return { holidays: HOLIDAY_NAMES, early: EARLY_CLOSE };
  if (!yearCache.has(y)) { const c = nyseHolidays(y); yearCache.set(y, { holidays: c.holidays, early: new Set(c.early) }); }
  return yearCache.get(y);
}

/** Why the market was closed on a day ('YYYY-MM-DD'): 'Saturday', 'Sunday', a holiday name, or null if it was open. */
export function closedReason(day) {
  const w = dow(day);
  if (w === 6) return 'Saturday';
  if (w === 0) return 'Sunday';
  return calendarFor(day).holidays[day] || null;
}
export const isTradingDay = (day) => closedReason(day) == null;
export const isEarlyClose = (day) => calendarFor(day).early.has(day);
/** Minutes after midnight ET when the regular session ends: 13:00 on early-close days, else 16:00. */
export const sessionCloseMinutes = (day) => (isEarlyClose(day) ? 780 : 960);

/**
 * The first trading day on or after `day`. `holidays` may be a Set or object of extra closed dates;
 * by default the NYSE calendar for that year is used.
 */
export function nextOpenDay(day, holidays) {
  const extra = holidays instanceof Set ? holidays : new Set(Object.keys(holidays || {}));
  let d = day;
  for (let i = 0; i < 15; i++, d = addDays(d, 1)) if (isTradingDay(d) && !extra.has(d)) return d;
  return d;
}

/** A random trading day between `from` and `to` (inclusive), using rand() in [0, 1). Never a weekend or holiday. */
export function randomTradingDay(rand, from, to) {
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
  for (let tries = 0; tries < 50; tries++) {
    const d = addDays(from, Math.floor(rand() * (span + 1)));
    if (isTradingDay(d)) return d;
  }
  return nextOpenDay(from);
}

/** Plain-English reason a replay date can't be used, with the next open day, or null if it's fine. */
export function replayDateProblem(day) {
  const why = closedReason(day);
  if (!why) return null;
  const next = nextOpenDay(day);
  return { why, next, message: `Markets were closed on ${day} (${why === 'Saturday' || why === 'Sunday' ? `a ${why}` : why}). The next open day was ${next}.` };
}

const nyDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const nyParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** Today's date in New York, 'YYYY-MM-DD'. */
export const nyToday = (date = new Date()) => nyDate.format(date);

/** US equity session for a moment in time (regular hours 9:30-16:00 ET, pre 4:00, after until 20:00), with NYSE holidays and early closes. */
export function marketSession(date = new Date()) {
  const p = Object.fromEntries(nyParts.formatToParts(date).map((x) => [x.type, x.value]));
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
  const clock = `${p.hour}:${p.minute}:${p.second} ET`;
  const until = (m) => { const d = m - mins; return d >= 60 ? `${Math.floor(d / 60)}h ${d % 60}m` : `${d}m`; };
  if (weekend) return { state: 'closed', label: 'Closed for the weekend', clock };
  const day = nyDate.format(date);
  const holiday = closedReason(day);
  if (holiday) return { state: 'closed', label: `Closed for a market holiday (${holiday})`, clock };
  const close = sessionCloseMinutes(day);
  const early = close === 780 ? ' (early close 1:00 ET)' : '';
  if (mins >= 570 && mins < close) return { state: 'open', label: `Market open · closes in ${until(close)}${early}`, clock };
  if (mins >= 240 && mins < 570) return { state: 'pre', label: `Pre-market · opens in ${until(570)}${early}`, clock };
  if (mins >= close && mins < 1200) return { state: 'after', label: `After hours · ends in ${until(1200)}`, clock };
  return { state: 'closed', label: mins < 240 ? `Closed · pre-market in ${until(240)}` : 'Closed · opens 9:30 ET', clock };
}

/**
 * Trading days a daily record last booked on `last` should already contain but doesn't: every trading day after
 * `last` up to yesterday in New York, plus today once `graceMins` have passed since its close (bookings run after
 * the close and scheduled jobs can start late). Holidays and weekends never count.
 */
export function missedSessions(last, date = new Date(), graceMins = 300) {
  if (!last) return [];
  const today = nyToday(date);
  const p = Object.fromEntries(nyParts.formatToParts(date).map((x) => [x.type, x.value]));
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const out = [];
  for (let d = addDays(last, 1), i = 0; d <= today && i < 400; d = addDays(d, 1), i++) {
    if (!isTradingDay(d)) continue;
    if (d === today && mins < sessionCloseMinutes(d) + graceMins) continue;
    out.push(d);
  }
  return out;
}
