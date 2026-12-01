// US market calendar: NYSE holidays, early closes and the New York session clock. Pure: no DOM.
// Source: https://www.nyse.com/markets/hours-calendars (2026-2027 checked against the page on 2026-12-01;
// 2025 confirmed from NYSE's published 2025 calendar, including the 2025-01-09 national day of mourning).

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

const nyDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const nyParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** US equity session for a moment in time (regular hours 9:30-16:00 ET, pre 4:00, after until 20:00), with NYSE holidays and early closes. */
export function marketSession(date = new Date()) {
  const p = Object.fromEntries(nyParts.formatToParts(date).map((x) => [x.type, x.value]));
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
  const clock = `${p.hour}:${p.minute}:${p.second} ET`;
  const until = (m) => { const d = m - mins; return d >= 60 ? `${Math.floor(d / 60)}h ${d % 60}m` : `${d}m`; };
  if (weekend) return { state: 'closed', label: 'Closed for the weekend', clock };
  const day = nyDate.format(date);
  if (HOLIDAYS.has(day)) return { state: 'closed', label: 'Closed for a market holiday', clock };
  const close = EARLY_CLOSE.has(day) ? 780 : 960;
  const early = close === 780 ? ' (early close 1:00 ET)' : '';
  if (mins >= 570 && mins < close) return { state: 'open', label: `Market open · closes in ${until(close)}${early}`, clock };
  if (mins >= 240 && mins < 570) return { state: 'pre', label: `Pre-market · opens in ${until(570)}${early}`, clock };
  if (mins >= close && mins < 1200) return { state: 'after', label: `After hours · ends in ${until(1200)}`, clock };
  return { state: 'closed', label: mins < 240 ? `Closed · pre-market in ${until(240)}` : 'Closed · opens 9:30 ET', clock };
}
