// GET /api/status -> which data sources are switched on (never returns key values).
import { hasAlpaca, hasAnthropic, send } from './_lib.js';

export default function handler(req, res) {
  send(res, 200, {
    marketData: hasAlpaca() ? 'alpaca' : 'demo',
    ask: hasAnthropic(),
    fundamentals: 'sec-edgar',
    askDailyLimit: Number(process.env.ASK_DAILY_LIMIT || 10),
    version: 'beta-0.1',
  });
}
