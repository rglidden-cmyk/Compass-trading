import { newAccount, DEFAULT_RISK } from '../core.js';
import { newTraining } from '../training.js';
import { newPracticeEvents } from '../practice.js';
import { migrateState, SCHEMA_VERSION } from '../schema.js';

export const MYSTERY_POOL = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AMD', 'NFLX', 'JPM', 'XOM', 'KO', 'DIS', 'INTC', 'WMT', 'COST', 'NKE', 'BA', 'PYPL', 'V', 'MA', 'UBER', 'SBUX', 'MCD', 'PLTR', 'CRM', 'ORCL', 'ADBE', 'SPY', 'QQQ'];

// ------------------------------------------------------------------ state
export const STORE = 'compass-beta-v1';
export const WORKSPACES = {
  briefing: { name: 'Morning Briefing', slots: ['TOP', 'WEI', 'MOST', 'W', 'GP', 'LEARN'] },
  research: { name: 'Stock Research', slots: ['DES', 'GP', 'FA', 'N', 'ASK', 'W'] },
  trader: { name: 'Day Trader Lite', slots: ['GIP', 'MOST', 'W', 'TRADE', 'PORT', 'JRNL'] },
  macro: { name: 'Macro Desk', slots: ['WEI', 'SECT', 'TOP', 'GP', 'W', 'LEARN'] },
};
export const INDEX_ETFS = [['SPY', 'S&P 500 (US large caps)'], ['QQQ', 'Nasdaq-100 (US tech-heavy)'], ['DIA', 'Dow Jones 30'], ['IWM', 'Russell 2000 (US small caps)'], ['EFA', 'Developed markets ex-US'], ['EEM', 'Emerging markets'], ['TLT', 'Long US Treasuries'], ['GLD', 'Gold']];
export const SECTOR_ETFS = [['XLK', 'Technology'], ['XLC', 'Communication'], ['XLY', 'Consumer discretionary'], ['XLP', 'Consumer staples'], ['XLF', 'Financials'], ['XLV', 'Health care'], ['XLI', 'Industrials'], ['XLE', 'Energy'], ['XLB', 'Materials'], ['XLU', 'Utilities'], ['XLRE', 'Real estate']];

export function defaults() {
  return {
    mode: 'simple', symbol: 'AAPL', watchlist: ['AAPL', 'MSFT', 'NVDA', 'SPY', 'TSLA'],
    workspace: 'research', slots: [...WORKSPACES.research.slots], focus: 0, range: '6M', smaOn: true,
    acct: newAccount(100000), risk: { ...DEFAULT_RISK }, missions: { lookup: false, why: false, trade: false, replay: false, pro: false }, replays: [],
    ask: { date: '', n: 0 }, notes: {}, lessonIdx: 0, train: newTraining(),
    schemaVersion: SCHEMA_VERSION, equityLog: [], practice: { events: newPracticeEvents() }, prefs: { reducedMotion: 'system' },
  };
}
export const S = load();
export const live = { prices: {}, snaps: {}, status: { marketData: 'demo', ask: false, askDailyLimit: 10 }, charts: new Set() };

export function load() {
  try {
    const s = migrateState(JSON.parse(localStorage.getItem(STORE) || 'null'));
    if (s && s.acct) return { ...defaults(), ...s, risk: { ...DEFAULT_RISK, ...s.risk }, train: { ...newTraining(), ...s.train } };
  } catch { /* ignore */ }
  return defaults();
}
export function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* storage full or blocked */ } }

/** "Reset paper account" keeps mode, watchlist and training (including practice progress). Mutates S in place so every module sees it. */
export function resetAccount() {
  const keep = { mode: S.mode, watchlist: S.watchlist, train: S.train, practice: S.practice, prefs: S.prefs };
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, defaults(), keep);
  save();
}
