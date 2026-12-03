// GET /api/status -> which data sources are switched on (never returns key values).
import { hasAlpaca, hasAnthropic, send } from './_lib.js';
import { hasAnyAI, providerOrder } from '../ingestion/llm.js';
import { askStore } from './ask.js';
import { hasFred } from './macro.js';
import { eventStore } from './event.js';

export const VERSION = 'beta-0.9';

export default function handler(req, res) {
  send(res, 200, {
    marketData: hasAlpaca() ? 'alpaca' : 'demo',
    ask: hasAnyAI(), askProvider: providerOrder()[0] || null,
    fundamentals: 'sec-edgar',
    macro: hasFred() ? 'fred' : 'off',
    askDailyLimit: Number(process.env.ASK_DAILY_LIMIT || 10),
    askLimitStore: askStore(), // 'upstash' (shared across servers) or 'memory' (per server process)
    analyticsStore: eventStore(), // where anonymous product events and feedback are kept
    founderMetrics: Boolean(process.env.ADMIN_TOKEN),
    version: VERSION,
  });
}
