// The Compass strategy catalog: the frozen champion, every pre-registered challenger, ablations and benchmarks.
// Settings mirror scripts/_books.mjs exactly (the paper record and the cross-market check use those definitions);
// this file only adds descriptions for people. Evaluation status is never stored here: pages derive it from the
// published research records, so a label can't claim more than the evidence shows.
import { math, mi, mo, mn, row, frac, sub, sup, sqrt, hat, paren, fn, sum, sp, mt, Phi } from './mathml.js';

const x_i = sub('x', row('i', mo(','), 't'));
const sizeEq = math('Position size', x_i, mo('='), sub('w', 'i'), mo('·'), fn('IDM'), mo('·'), frac(row(sum(mi('j')), sub('w', 'j'), sub('f', row('i', 'j'))), mn(10)), mo('·'), frac(sub('σ', 'target'), sub(hat('σ'), row('i', mo(','), 't'))));

export const CHAMPION_ID = 'champion';
export const CHAMPION_FROZEN = '2026-12-03';

export const STRATEGIES = [
  {
    id: 'champion', name: 'Champion', role: 'champion', short: 'Frozen holdout configuration',
    cite: 'Moskowitz, Ooi & Pedersen 2012; Hurst, Ooi & Pedersen 2017; Schäfer & Strimmer 2005; Moreira & Muir 2017',
    description: 'A diversified trend-following portfolio across 25 ETFs. Ten trend rules at several speeds vote on each asset; each asset is sized to the same risk, correlated assets share a budget, and an overlay holds the whole book to a 10% volatility target.',
    signal: 'Four EWMA crossovers (8/32, 16/64, 32/128, 64/256), three breakouts (20, 80, 160 days), two momentum rules (126, 252 days) and a 5-day reversal. Each forecast is scaled to an average absolute value of 10 and capped at ±20.',
    construction: 'Rules are grouped into correlation clusters and weighted by cluster. Correlations are shrunk toward their average (Schäfer–Strimmer) before the instrument diversification multiplier (IDM) is computed.',
    risk: '10% portfolio volatility target; 20% per-asset volatility target; 25% cap per asset; gross exposure ≤ 100%; 2% no-trade buffer; 5 bps cost per trade; rebalanced every 21 trading days.',
    data: 'Daily closes for the 25 ETFs in research/universe.json. No intraday data, no fundamentals.',
    settings: { volTarget: 0.1, assetVolTarget: 0.2, maxAsset: 0.25, maxGross: 1, rebalance: 21, buffer: 0.02, costBps: 5, xsTilt: 0 },
    equation: sizeEq, book: 'early',
    history: [['2026-12-03', 'Chosen on the first 70% of dates from 5 logged variants, judged once on the last 30% (holdout), then frozen.'], ['2026-12-04', 'Backcast 1996–2018 (one run).'], ['2026-12-04', 'Cross-market check on 25 never-used funds (one run).']],
  },
  {
    id: 'tbill-cash', name: 'T-bill cash', role: 'challenger', short: 'Idle cash earns T-bills',
    cite: 'Treasury bill ETF (BIL) as the cash return',
    description: 'Identical to the champion, except that the share of the account not invested earns the T-bill fund\'s return instead of 0%. The champion often runs below 100% invested, so uninvested cash is a large, ignored drag.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Same as the champion; cash is not leveraged.',
    data: 'Champion data plus daily closes of BIL.',
    settings: { cash: 'BIL' }, book: 'late',
    equation: math('Cash return', sub('r', row('p', mo(','), 't')), mo('='), sum(mi('i')), sub('x', 'i'), sub('r', 'i'), mo('+'), paren(mn(1), mo('−'), sum(mi('i')), sub('x', 'i')), sub('r', 'T-bill')),
  },
  {
    id: 'no-overlay', name: 'No overlay', role: 'ablation', short: 'Ablation: without the risk overlay',
    cite: 'Ablation of Moreira & Muir 2017',
    description: 'The champion with the portfolio risk overlay switched off, to measure what the overlay adds. Positions keep their per-asset sizing but the book is not rescaled to the volatility target.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'No portfolio-level volatility targeting.',
    data: 'Same as the champion.', settings: { riskOverlay: false }, book: 'early',
    equation: math('Without overlay', sub('x', 'i'), mo('='), sub('w', 'i'), mo('·'), fn('IDM'), mo('·'), frac(sub('f', 'i'), mn(10)), mo('·'), frac(sub('σ', 'target'), sub(hat('σ'), 'i'))),
  },
  {
    id: 'carry', name: 'Carry', role: 'challenger', short: 'Halve longs with negative carry',
    cite: 'Koijen, Moskowitz, Pedersen & Vrugt 2018',
    description: 'Estimates each income fund\'s carry as its trailing 12-month distribution yield minus the T-bill yield, and halves long positions whose carry is negative.',
    signal: 'Champion signals, multiplied by 0.5 for longs when carry < 0.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Champion data plus dividend history (Tiingo). Runs on the paper record only when a Tiingo key is configured.',
    settings: { carry: true, carryShrink: 0.5 }, book: 'late',
    equation: math('Carry', sub('c', 't'), mo('='), frac(row(mt('distributions'), sub('', '12m')), sub('P', 't')), mo('−'), sub('y', row(mt('T-bill'), mo(','), 't'))),
  },
  {
    id: 'yang-zhang', name: 'Yang–Zhang volatility', role: 'challenger', short: 'Range-based volatility estimator',
    cite: 'Yang & Zhang 2000',
    description: 'Replaces close-to-close volatility with the Yang–Zhang estimator, which also uses open, high and low prices. For the same window it is less noisy, so position sizes move less for random reasons.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Asset volatility from OHLC over 60 days.',
    data: 'Daily open, high, low and close.', settings: { model: { volEstimator: 'yz' } }, book: 'late',
    equation: math('Yang-Zhang variance', sup('σ', 2), mo('='), subsup0('σ', 'o'), mo('+'), mi('k'), subsup0('σ', 'c'), mo('+'), paren(mn(1), mo('−'), mi('k')), subsup0('σ', 'RS'), sp(), mi('k'), mo('='), frac(mn('0.34'), row(mn('1.34'), mo('+'), frac(row('n', mo('+'), mn(1)), row('n', mo('−'), mn(1)))))),
  },
  {
    id: 'weekly', name: 'Weekly rebalance', role: 'challenger', short: 'Rebalance every 5 days',
    cite: 'Turnover sensitivity test',
    description: 'The champion, rebalanced weekly instead of every 21 trading days. Faster reaction against more trading cost.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Rebalance every 5 trading days.',
    data: 'Same as the champion.', settings: { rebalance: 5 }, book: 'early',
    equation: math('Rebalance schedule', mi('t'), mo('∈'), row(mo('{'), sub('t', '0'), mo(','), sub('t', '0'), mo('+'), mn(5), mo(','), sub('t', '0'), mo('+'), mn(10), mo(','), mo('…'), mo('}'))),
  },
  {
    id: 'kalman', name: 'Kalman trend', role: 'challenger', short: '+ Kalman-filter trend signal',
    cite: 'Benhamou 2016',
    description: 'Adds a local-linear-trend Kalman filter on log prices. The filtered slope divided by the noise level becomes an eleventh trend forecast.',
    signal: 'Champion rules plus ŝₜ / √rₜ from a two-state Kalman filter (level and slope).', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { kalman: true } }, book: 'late',
    equation: math('Kalman forecast', sub('x', 't'), mo('='), mi('F'), sub('x', row('t', mo('−'), mn(1))), mo('+'), sub('w', 't'), sp(), sub('x', 't'), mo('='), paren(sub('ℓ', 't'), mo(','), sub('s', 't')), sp(), sub('f', 't'), mo('='), frac(sub(hat('s'), 't'), sqrt(sub('r', 't')))),
  },
  {
    id: 'linear-trend', name: 'Linear trend', role: 'challenger', short: '+ least-squares trend t-statistic',
    cite: 'Baltas & Kosowski 2013',
    description: 'Fits log price on time over the last 252 days and uses the slope\'s t-statistic, clipped to ±10, as an extra forecast. Fitting the whole path reacts less to single days.',
    signal: 'Champion rules plus the slope t-statistic.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { lintrend: true } }, book: 'late',
    equation: math('Linear trend', mi('ln'), sub('P', row('t', mo('−'), 'k')), mo('='), mi('a'), mo('+'), mi('b'), mi('k'), mo('+'), sub('ε', 'k'), sp(), sub('f', 't'), mo('='), fn('clip'), paren(frac(hat('b'), row(fn('se'), paren(hat('b')))), mo(','), mo('−'), mn(10), mo(','), mn(10))),
  },
  {
    id: 'xs-tilt', name: 'Cross-sectional tilt', role: 'challenger', short: 'Lean toward the strongest assets',
    cite: 'Jegadeesh & Titman 1993; Asness, Moskowitz & Pedersen 2013',
    description: 'Tilts the champion\'s targets toward assets with the strongest 12-month momentum relative to the others (tilt 0.5).',
    signal: 'Champion forecasts × (1 + 0.5 × cross-sectional momentum rank score).', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { xsTilt: 0.5 }, book: 'early',
    equation: math('Cross-sectional tilt', sub(mi('x′'), 'i'), mo('='), sub('x', 'i'), paren(mn(1), mo('+'), mi('λ'), sub('z', 'i')), sp(), mi('λ'), mo('='), mn('0.5')),
  },
  {
    id: 'vol-12', name: '12% volatility', role: 'challenger', short: 'Higher risk target',
    cite: 'Risk-target sensitivity', description: 'The champion with a 12% portfolio volatility target instead of 10%.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: '12% volatility target.',
    data: 'Same as the champion.', settings: { volTarget: 0.12 }, book: 'early',
    equation: math('Risk target', sub('σ', 'target'), mo('='), mn('0.12')),
  },
  {
    id: 'slow-only', name: 'Slow only', role: 'challenger', short: 'Drops the fastest signals',
    cite: 'Recent studies find short-horizon trend has weakened',
    description: 'Removes EWMAC 8/32, the 20-day breakout and the 5-day reversal, keeping medium and slow rules only.',
    signal: 'Seven of the ten rules.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] } }, book: 'early',
    equation: math('Rule set', mi('J'), mo('='), mi('J'), mo('∖'), row(mo('{'), mt('EWMAC 8/32'), mo(','), mt('Breakout 20'), mo(','), mt('Reversal 5'), mo('}'))),
  },
  {
    id: 'barbell', name: 'Barbell', role: 'challenger', short: 'Fast and slow, no medium',
    cite: 'Etienne et al. 2025',
    description: 'Keeps the fastest and slowest rules and drops the medium horizons (EWMAC 16/64 and 32/128, the 80-day breakout, 126-day momentum).',
    signal: 'Six of the ten rules.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] } }, book: 'late',
    equation: math('Barbell rule set', mi('J'), mo('='), sub('J', 'fast'), mo('∪'), sub('J', 'slow')),
  },
  {
    id: 'erc', name: 'Equal risk contribution', role: 'challenger', short: 'Each asset adds the same risk',
    cite: 'Maillard, Roncalli & Teïletche 2010',
    description: 'Replaces cluster weights with equal-risk-contribution weights, solved by cyclical coordinate descent, so each ETF contributes exactly the same share of portfolio variance.',
    signal: 'Same as the champion.', construction: 'ERC weights on the shrunk covariance matrix.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { weighting: 'erc' }, book: 'late',
    equation: math('Equal risk contribution', sub('w', 'i'), sub(paren(mi('Σ'), mi('w')), 'i'), mo('='), sub('w', 'j'), sub(paren(mi('Σ'), mi('w')), 'j'), sp(), mo('∀'), mi('i'), mo(','), mi('j')),
  },
  {
    id: 'regime', name: 'Regime sizing', role: 'challenger', short: 'Exposure per momentum state',
    cite: 'Goulding, Harvey & Mazzoleni 2023; Zakamulin 2026',
    description: 'Classifies each asset into bull, bear, correction or rebound from the signs of its 12-month and 1-month returns, and scales exposure by each state\'s Sharpe-optimal μ/σ², learned walk-forward only from states already observed.',
    signal: 'Champion forecasts × a state multiplier.', construction: 'Same as the champion.', risk: 'Multiplier capped to [0, 1.5]; 1 until a state has 250 observations.',
    data: 'Same as the champion.', settings: { regime: true }, book: 'late',
    equation: math('Regime multiplier', sub('m', 'k'), mo('='), fn('clip'), paren(frac(row(sub('μ', 'k'), mo('/'), subsup0('σ', 'k')), row(sub('μ', 'bull'), mo('/'), subsup0('σ', 'bull'))), mo(','), mn(0), mo(','), mn('1.5'))),
  },
  {
    id: 'es-overlay', name: 'Expected-shortfall overlay', role: 'challenger', short: 'Cuts risk on fat tails',
    cite: 'Rockafellar & Uryasev 2000',
    description: 'Adds a second overlay that scales the book down when the 97.5% expected shortfall of its recent returns exceeds what a normal distribution at the volatility target would imply.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Scale down if ES₉₇.₅ > 2.338 σ_target / √252.',
    data: 'Same as the champion.', settings: { esOverlay: true }, book: 'late',
    equation: math('Expected shortfall', sub('ES', 'α'), mo('='), mo('−'), mi('E'), brk(mi('R'), mo('|'), mi('R'), mo('≤'), sub('VaR', 'α'))),
  },
  {
    id: 'advanced', name: 'Advanced', role: 'challenger', short: 'Kalman + ERC + ES together',
    cite: 'Combination of three challengers',
    description: 'All three of the Kalman trend signal, equal-risk-contribution weights and the expected-shortfall overlay at once.',
    signal: 'Champion rules plus Kalman.', construction: 'ERC weights.', risk: 'Volatility and expected-shortfall overlays.',
    data: 'Same as the champion.', settings: { weighting: 'erc', esOverlay: true, model: { kalman: true } }, book: 'late',
    equation: math('Combined', mt('Kalman'), mo('+'), mt('ERC'), mo('+'), sub('ES', '97.5%')),
  },
  {
    id: 'aggressive', name: 'Aggressive', role: 'challenger', short: 'Up to 2× gross, financing charged',
    cite: 'Leverage sensitivity',
    description: 'A 50% volatility target with up to 2× gross exposure and 60% per asset, with financing charged on borrowed money. Shows what leverage does to the same signals.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: '50% vol target, 2× gross cap, 60% per-asset cap, 5% financing.',
    data: 'Same as the champion.', settings: { volTarget: 0.5, maxGross: 2, maxAsset: 0.6 }, book: 'early',
    equation: math('Leverage', sum(mi('i')), abs0(sub('x', 'i')), mo('≤'), mn(2)),
  },
  {
    id: '60-40', name: '60/40', role: 'benchmark', short: '60% SPY / 40% IEF', cite: 'Benchmark',
    description: 'The classic balanced portfolio, rebalanced monthly. Every version must beat this to matter.',
    signal: 'None.', construction: 'Fixed weights.', risk: 'None.', data: 'SPY and IEF daily closes.', settings: { SPY: 0.6, IEF: 0.4 }, book: 'early',
    equation: math('Fixed mix', sub('r', 'p'), mo('='), mn('0.6'), sub('r', 'SPY'), mo('+'), mn('0.4'), sub('r', 'IEF')),
  },
  {
    id: 'spy', name: 'SPY', role: 'benchmark', short: 'US large caps', cite: 'Benchmark',
    description: 'Buy and hold the S&P 500 ETF.', signal: 'None.', construction: '100% SPY.', risk: 'None.', data: 'SPY daily closes.', settings: { SPY: 1 }, book: 'early',
    equation: math('Buy and hold', sub('r', 'p'), mo('='), sub('r', 'SPY')),
  },
];

function subsup0(a, b) { return `<msubsup><mi>${a}</mi><mi>${b}</mi><mn>2</mn></msubsup>`; }
function brk(...xs) { return `<mrow><mo>[</mo>${xs.join('')}<mo>]</mo></mrow>`; }
function abs0(x) { return `<mrow><mo>|</mo>${x}<mo>|</mo></mrow>`; }

export const byId = Object.fromEntries(STRATEGIES.map((s) => [s.id, s]));
export const ROLE_LABEL = { champion: 'Champion', challenger: 'Challenger', ablation: 'Ablation', benchmark: 'Benchmark' };

/** Days the paper record must hold before a book can be judged (the paper report's own threshold). */
export const MIN_PAPER_DAYS = 60;

/**
 * Evaluation status, derived only from published records. Returns { key, label, tone, why }.
 * Paper verdicts are used once a book has MIN_PAPER_DAYS days; until then the honest label is "Insufficient
 * observations" (if it's being tracked) or "Experimental" (if it isn't yet). Benchmarks have no status.
 */
export function statusOf(s, { paper } = {}) {
  if (s.role === 'benchmark') return { key: 'benchmark', label: 'Benchmark', tone: 'neu', why: 'Reference portfolio; not evaluated.' };
  const books = paper?.books || {}, entries = paper?.entries || [];
  if (!books[s.id]) return { key: 'experimental', label: 'Experimental', tone: 'warn', why: s.book === 'late' ? 'Pre-registered; its forward paper book has not started in the published record yet.' : 'Not in the published paper record.' };
  const days = entries.filter((e) => e.books?.[s.id]).length - 1;
  const v = paper?.verdicts?.[s.id];
  if (days < MIN_PAPER_DAYS || !v) return { key: 'insufficient', label: 'Insufficient observations', tone: 'info', why: `${Math.max(0, days)} forward trading day${days === 1 ? '' : 's'} recorded; at least ${MIN_PAPER_DAYS} are needed before a verdict.`, days: Math.max(0, days) };
  const map = { Verified: ['verified', 'pos'], Promising: ['promising', 'info'], Unproven: ['under-evaluation', 'neu'] };
  const [key, tone] = map[v] || ['rejected', 'neg'];
  return { key, label: key === 'under-evaluation' ? 'Under evaluation' : key === 'rejected' ? 'Rejected' : v, tone, why: `Compass Verify verdict on ${days} forward days: ${v}.`, days };
}

/**
 * Engine options for a version (what trendPortfolio receives), identical to scripts/_books.mjs: the champion's frozen
 * settings plus the version's own change. A unit test checks the two never drift apart. T-bill cash additionally needs
 * BIL bars as `cash`; carry needs dividend data (Tiingo) and is not runnable in the browser.
 */
export function engineOptions(id, { aggressiveVolTarget = 0.3 } = {}) {
  const champ = { volTarget: 0.1, xsTilt: 0 };
  const map = {
    champion: champ, 'tbill-cash': { ...champ }, carry: { ...champ }, 'no-overlay': { ...champ, riskOverlay: false }, 'yang-zhang': { ...champ, model: { volEstimator: 'yz' } },
    weekly: { ...champ, rebalance: 5 }, kalman: { ...champ, model: { kalman: true } }, 'linear-trend': { ...champ, model: { lintrend: true } }, 'xs-tilt': { ...champ, xsTilt: 0.5 },
    'vol-12': { ...champ, volTarget: 0.12 }, 'slow-only': { ...champ, model: { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] } },
    barbell: { ...champ, model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] } }, erc: { ...champ, weighting: 'erc' }, regime: { ...champ, regime: true },
    'es-overlay': { ...champ, esOverlay: true }, advanced: { ...champ, weighting: 'erc', esOverlay: true, model: { kalman: true } },
    aggressive: { ...champ, volTarget: aggressiveVolTarget, maxGross: 2, maxAsset: 0.6 },
  };
  return map[id] ? JSON.parse(JSON.stringify(map[id])) : null;
}
