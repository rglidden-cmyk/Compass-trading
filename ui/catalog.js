// The Compass strategy catalog: the frozen champion, every pre-registered challenger, ablations and benchmarks.
// Settings mirror scripts/_books.mjs exactly (the paper record and the cross-market check use those definitions);
// this file only adds descriptions for people. Evaluation status is never stored here: pages derive it from the
// published research records, so a label can't claim more than the evidence shows.

import { bookedDays } from '../paper-book.js';
export const CHAMPION_ID = 'champion';
export const CHAMPION_FROZEN = '2026-12-03';

export const STRATEGIES = [
  {
    id: 'champion', name: 'Champion', role: 'champion', short: 'The rules in use',
    cite: 'Moskowitz, Ooi & Pedersen 2012; Hurst, Ooi & Pedersen 2017; Schäfer & Strimmer 2005; Moreira & Muir 2017',
    description: 'A diversified trend-following portfolio across 25 ETFs. Ten trend rules at several speeds vote on each asset; each asset is sized to the same risk, correlated assets share a budget, and an overlay holds the whole book to a 10% volatility target.',
    signal: 'Four EWMA crossovers (8/32, 16/64, 32/128, 64/256), three breakouts (20, 80, 160 days), two momentum rules (126, 252 days) and a 5-day reversal. Each forecast is scaled to an average absolute value of 10 and capped at ±20.',
    construction: 'Within each fund, the ten rules are blended with weights refit every 21 trading days from the past year: more weight to rules that earned more for the risk they took, none to rules with no edge. Across funds, funds that move together are grouped into clusters (refit once a year on the last three years), and each cluster gets an equal share. Correlations are shrunk toward their average (Schäfer–Strimmer) before the diversification multiplier is computed.',
    risk: '10% portfolio volatility target; 20% per-asset volatility target; 25% cap per asset; gross exposure ≤ 100%. A risk overlay scales the whole book toward the 10% target, down whenever needed and up by at most 2×. 2% no-trade buffer; 5 bps cost per trade; rebalanced every 21 trading days; idle cash earns 0%.',
    data: 'Daily closes for the 25 ETFs in research/universe.json. No intraday data, no fundamentals.',
    settings: { volTarget: 0.1, assetVolTarget: 0.2, maxAsset: 0.25, maxGross: 1, rebalance: 21, buffer: 0.02, costBps: 5, xsTilt: 0 },
    history: [['2026-12-03', 'Chosen on the first 70% of dates from 5 logged variants, judged once on the last 30% (holdout), then frozen.'], ['2026-12-04', 'Backcast 1996–2018 (one run).'], ['2026-12-04', 'Cross-market check on 25 never-used funds (one run).'], ['2026-12-07', 'Calendar check on training-era data: the same settings on each of the 21 possible rebalance days ranged from 0.43 to 0.60 in Sharpe ratio (diagnostic, nothing changed).'], ['2026-12-07', 'Promotion rule fixed: once a year a challenger may replace the champion only if it beats it on unseen days by more than luck explains.']],
  },
  {
    id: 'tbill-cash', name: 'T-bill cash', role: 'challenger', short: 'Idle cash earns T-bills',
    cite: 'Treasury bill ETF (BIL) as the cash return',
    description: 'Identical to the champion, except that the share of the account not invested earns the T-bill fund\'s return instead of 0%. The champion often runs below 100% invested, so uninvested cash is a large, ignored drag.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Same as the champion; cash is not leveraged.',
    data: 'Champion data plus daily closes of BIL.',
    settings: { cash: 'BIL' }, book: 'late',
  },
  {
    id: 'no-overlay', name: 'No overlay', role: 'ablation', short: 'Ablation: without the risk overlay',
    cite: 'Ablation of Moreira & Muir 2017',
    description: 'The champion with the portfolio risk overlay switched off, to measure what the overlay adds. Positions keep their per-asset sizing but the book is not rescaled to the volatility target.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'No portfolio-level volatility targeting.',
    data: 'Same as the champion.', settings: { riskOverlay: false }, book: 'early',
  },
  {
    id: 'carry', name: 'Carry', role: 'challenger', short: 'Halve longs with negative carry',
    cite: 'Koijen, Moskowitz, Pedersen & Vrugt 2018',
    description: 'Estimates each income fund\'s carry as its trailing 12-month distribution yield minus the T-bill yield, and halves long positions whose carry is negative.',
    signal: 'Champion signals, multiplied by 0.5 for longs when carry < 0.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Champion data plus dividend history (Tiingo). Runs on the paper record only when a Tiingo key is configured.',
    settings: { carry: true, carryShrink: 0.5 }, book: 'late',
  },
  {
    id: 'yang-zhang', name: 'Yang–Zhang volatility', role: 'challenger', short: 'Range-based volatility estimator',
    cite: 'Yang & Zhang 2000',
    description: 'Replaces close-to-close volatility with the Yang–Zhang estimator, which also uses open, high and low prices. For the same window it is less noisy, so position sizes move less for random reasons.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Asset volatility from OHLC over 60 days.',
    data: 'Daily open, high, low and close.', settings: { model: { volEstimator: 'yz' } }, book: 'late',
  },
  {
    id: 'weekly', name: 'Weekly rebalance', role: 'challenger', short: 'Rebalance every 5 days',
    cite: 'Turnover sensitivity test',
    description: 'The champion, rebalanced weekly instead of every 21 trading days. Faster reaction against more trading cost.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Rebalance every 5 trading days.',
    data: 'Same as the champion.', settings: { rebalance: 5 }, book: 'early',
  },
  {
    id: 'kalman', name: 'Kalman trend', role: 'challenger', short: '+ Kalman-filter trend signal',
    cite: 'Benhamou 2016',
    description: 'Adds a local-linear-trend Kalman filter on log prices. The filtered slope divided by the noise level becomes an eleventh trend forecast.',
    signal: 'Champion rules plus one more: a Kalman filter tracks each fund\'s price level and its slope, and the rule says how strong the slope is compared with recent day-to-day noise.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { kalman: true } }, book: 'late',
  },
  {
    id: 'linear-trend', name: 'Linear trend', role: 'challenger', short: '+ least-squares trend t-statistic',
    cite: 'Baltas & Kosowski 2013',
    description: 'Fits log price on time over the last 252 days and uses the slope\'s t-statistic, clipped to ±10, as an extra forecast. Fitting the whole path reacts less to single days.',
    signal: 'Champion rules plus the slope t-statistic.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { lintrend: true } }, book: 'late',
  },
  {
    id: 'xs-tilt', name: 'Cross-sectional tilt', role: 'challenger', short: 'Lean toward the strongest assets',
    cite: 'Jegadeesh & Titman 1993; Asness, Moskowitz & Pedersen 2013',
    description: 'Leans the champion\'s weights toward the funds that have risen most over the past year compared with the others, and away from the weakest.',
    signal: 'Same as the champion.', construction: 'At each rebalance the funds are ranked by their return over the past year, leaving out the latest month. The strongest fund\'s weight is raised by half, the weakest\'s cut by half, and the rest in between.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { xsTilt: 0.5 }, book: 'early',
  },
  {
    id: 'vol-12', name: '12% volatility', role: 'challenger', short: 'Higher risk target',
    cite: 'Risk-target sensitivity', description: 'The champion with a 12% portfolio volatility target instead of 10%.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: '12% volatility target.',
    data: 'Same as the champion.', settings: { volTarget: 0.12 }, book: 'early',
  },
  {
    id: 'slow-only', name: 'Slow only', role: 'challenger', short: 'Drops the fastest signals',
    cite: 'Recent studies find short-horizon trend has weakened',
    description: 'Removes EWMAC 8/32, the 20-day breakout and the 5-day reversal, keeping medium and slow rules only.',
    signal: 'Seven of the ten rules.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] } }, book: 'early',
  },
  {
    id: 'barbell', name: 'Barbell', role: 'challenger', short: 'Fast and slow, no medium',
    cite: 'Etienne et al. 2025',
    description: 'Keeps the fastest and slowest rules and drops the medium horizons (EWMAC 16/64 and 32/128, the 80-day breakout, 126-day momentum).',
    signal: 'Six of the ten rules.', construction: 'Same as the champion.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] } }, book: 'late',
  },
  {
    id: 'erc', name: 'Equal risk contribution', role: 'challenger', short: 'Each asset adds the same risk',
    cite: 'Maillard, Roncalli & Teïletche 2010',
    description: 'Replaces cluster weights with equal-risk-contribution weights, solved by cyclical coordinate descent, so each ETF contributes exactly the same share of portfolio variance.',
    signal: 'Same as the champion.', construction: 'ERC weights on the shrunk covariance matrix.', risk: 'Same as the champion.',
    data: 'Same as the champion.', settings: { weighting: 'erc' }, book: 'late',
  },
  {
    id: 'regime', name: 'Regime sizing', role: 'challenger', short: 'Exposure per momentum state',
    cite: 'Goulding, Harvey & Mazzoleni 2023; Zakamulin 2026',
    description: 'Classifies each asset into bull, bear, correction or rebound from the signs of its 12-month and 1-month returns, and sizes each state by how well it has paid for its risk so far, compared with the bull state. It learns only from days already past.',
    signal: 'Champion positions, each multiplied by its fund\'s current state multiplier.', construction: 'Same as the champion.', risk: 'Each state\'s multiplier stays between 0 and 1.5, and is 1 until that state has been seen 250 times.',
    data: 'Same as the champion.', settings: { regime: true }, book: 'late',
  },
  {
    id: 'es-overlay', name: 'Expected-shortfall overlay', role: 'challenger', short: 'Cuts risk on fat tails',
    cite: 'Rockafellar & Uryasev 2000',
    description: 'Adds a second overlay that scales the book down when the 97.5% expected shortfall of its recent returns exceeds what a normal distribution at the volatility target would imply.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: 'Looks at the worst 2.5% of the planned book\'s days over the past year. If they average a bigger loss than a calm, bell-shaped market at the 10% target would give, the book is scaled down until they don\'t. It never scales up.',
    data: 'Same as the champion.', settings: { esOverlay: true }, book: 'late',
  },
  {
    id: 'advanced', name: 'Advanced', role: 'challenger', short: 'Kalman + ERC + ES together',
    cite: 'Combination of three challengers',
    description: 'All three of the Kalman trend signal, equal-risk-contribution weights and the expected-shortfall overlay at once.',
    signal: 'Champion rules plus Kalman.', construction: 'ERC weights.', risk: 'Volatility and expected-shortfall overlays.',
    data: 'Same as the champion.', settings: { weighting: 'erc', esOverlay: true, model: { kalman: true } }, book: 'late',
  },
  {
    id: 'core-satellite', name: 'Core and satellite', role: 'challenger', short: 'Half buy-and-hold, half trend',
    cite: 'Playbook 3.6, option C',
    description: 'Holds half the capital as an equal-weight buy-and-hold core across the live funds and runs the champion on the other half. The backcast showed the champion\'s crash protection but a much lower return than buy-and-hold, because it often sits partly in cash in calm uptrends. The core collects those long-run premia, and the trend half still cuts risk in long falls. Idle cash in the trend half earns T-bills (BIL), as it would in a real account. The 50% share was fixed in advance, not fitted.',
    signal: 'Same as the champion, on half the capital.', construction: '50% equal weight across live funds plus 50% champion book; idle cash in BIL.', risk: 'Overlays size the trend half only.',
    data: 'Same as the champion.', settings: { core: 0.5, cash: 'BIL' }, book: 'late',
  },
  {
    id: 'tranched', name: 'Tranched', role: 'challenger', short: 'The champion, trading on four calendars',
    cite: 'Hoffstein, Faber & Braun 2020 (rebalance timing luck); experiment A-001',
    description: 'Identical to the champion, except that the money is split into four equal parts that trade on different days of the 21-day cycle. On 28 years of training-era data the champion\'s result moved a lot with nothing changed but the day of the month it trades (Sharpe from 0.43 to 0.60, worst drop from 13.5% to 22.7%). Spreading the trades over the month removes that luck; it is not expected to raise the average result.',
    signal: 'Same as the champion.', construction: 'Four copies of the champion, each rebalancing every 21 trading days, offset by 0, 5, 11 and 16 days; their holdings are averaged.',
    risk: 'Same as the champion. Each part pays its own trading costs.',
    data: 'Same as the champion.', settings: { tranches: 4 }, book: 'late',
  },
  {
    id: 'partial-trade', name: 'Partial trading', role: 'challenger', short: 'Trades half of each change',
    cite: 'Gârleanu & Pedersen 2013 (trading with costs); experiment A-004',
    description: 'Identical to the champion, except that at each rebalance it moves every holding only half of the way to its new target. Part of every change in the targets is noise that would be traded back later, and moving half way nets some of it out before it is paid for. It still closes a holding completely when the target is zero. On 28 years of training-era data, averaged over all 21 rebalance calendars, it traded 38% less, with a Sharpe ratio of 0.57 against the champion\'s 0.53 and a worst drop of 16.3% against 17.6%. That is a reason to test it on unseen days, not evidence that it is better.',
    signal: 'Same as the champion.', construction: 'Same targets as the champion. Each rebalance trades half of the gap between a holding and its target; whether to trade still depends on the whole gap and the 2% buffer, and a holding whose target is zero is closed completely.',
    risk: 'Same limits as the champion. It reaches a new target over about two rebalances instead of one, so it also cuts a position more slowly when the target falls but stays above zero.',
    data: 'Same as the champion.', settings: { tradeRate: 0.5 }, book: 'late',
  },
  {
    id: 'equal-rules', name: 'Equal rule weights', role: 'challenger', short: 'The same share for every rule',
    cite: 'DeMiguel, Garlappi & Uppal 2009 (equal against fitted weights); experiment A-005',
    description: 'Identical to the champion, except that inside each fund its ten rules get the same share of the blend, instead of weights fitted every month on the past year of their returns. A year is far too short to tell the rules apart, so fitted weights mostly follow luck. On 28 years of training-era data they moved about a fifth of the weight every month and gave the one rule that bets against the trend twice an equal share. With equal shares the Sharpe ratio averaged 0.60 against 0.53 over 21 trading calendars, with 16% less trading, and was higher on 14 of the 21. Training-era results only: the forward record decides.',
    signal: 'Same ten rules as the champion.', construction: 'Within each fund, every rule that has a forecast gets an equal share of the blend, and nothing is fitted. The blend is scaled for diversification by the champion\'s own measure, and the portfolio is built as in the champion.',
    risk: 'Same limits as the champion.',
    data: 'Same as the champion.', settings: { model: { weights: 'equal' } }, book: 'late',
  },
  {
    id: 'equal-partial', name: 'Equal rules, half-way trading', role: 'challenger', short: 'Both turnover fixes together',
    cite: 'DeMiguel, Garlappi & Uppal 2009; Gârleanu & Pedersen 2013; experiment A-006',
    description: 'The champion with two changes at once, each also tried on its own: the same share for each of its ten rules in every fund (Equal rule weights), and half of the gap to each new target traded at each rebalance (Partial trading). They work on different layers, the signal inside each fund and the trading of the whole book, so they were tested together. On 28 years of training-era data, averaged over all 21 rebalance calendars, the Sharpe ratio was 0.63, against 0.60 for equal rule weights alone, 0.57 for half-way trading alone and 0.53 for the champion. It traded half as much as the champion, and its worst drop was 15.4% against 17.6%. This is the third look at the same years, so it is a reason to watch the book on unseen days, not evidence that it is better.',
    signal: 'Same ten rules as the champion, with equal shares inside each fund.', construction: 'Targets built as in the champion from the equal-share blend. Each rebalance trades half of the gap between a holding and its target; whether to trade still depends on the whole gap and the 2% buffer, and a holding whose target is zero is closed completely.',
    risk: 'Same limits as the champion. Like partial trading, it reaches a new target over about two rebalances.',
    data: 'Same as the champion.', settings: { tradeRate: 0.5, model: { weights: 'equal' } }, book: 'late',
  },
  {
    id: 'dd-brake', name: 'Loss brake', role: 'challenger', short: 'Steps back after its own losses',
    cite: 'Drawdown control; experiment A-009',
    description: 'Identical to the champion, except for a brake on its own losses. When the whole book is more than 10% below its best value of the past year, every holding is cut, down to half size at a 20% fall, and restored as the book recovers. On 28 years of training-era data, averaged over all 21 rebalance calendars, it changed very little: the worst drop was 17.4% against 17.6%, with the same Sharpe ratio of 0.53. It met the rule fixed before the run, so it is tracked on unseen days, but nothing so far suggests it is better.',
    signal: 'Same as the champion.', construction: 'Same as the champion, then every target is multiplied by the brake.',
    risk: 'Same limits as the champion, plus the brake: full size down to a 10% fall from the past year\'s high, half size at 20% and beyond, in a straight line between. It is checked at each rebalance.',
    data: 'Same as the champion.', settings: { ddBrake: true }, book: 'late',
  },
  {
    id: 'aggressive', name: 'Aggressive', role: 'challenger', short: 'Up to 2× gross, financing charged',
    cite: 'Leverage sensitivity',
    description: 'A 50% volatility target with up to 2× gross exposure and 60% per asset, with financing charged on borrowed money. Shows what leverage does to the same signals.',
    signal: 'Same as the champion.', construction: 'Same as the champion.', risk: '50% vol target, 2× gross cap, 60% per-asset cap, 5% financing.',
    data: 'Same as the champion.', settings: { volTarget: 0.5, maxGross: 2, maxAsset: 0.6 }, book: 'early',
  },
  {
    id: '60-40', name: '60/40', role: 'benchmark', short: '60% SPY / 40% IEF', cite: 'Benchmark',
    description: 'The classic balanced portfolio, rebalanced monthly. Every version must beat this to matter.',
    signal: 'None.', construction: 'Fixed weights.', risk: 'None.', data: 'SPY and IEF daily closes.', settings: { SPY: 0.6, IEF: 0.4 }, book: 'early',
  },
  {
    id: 'spy', name: 'SPY', role: 'benchmark', short: 'US large caps', cite: 'Benchmark',
    description: 'Buy and hold the S&P 500 ETF.', signal: 'None.', construction: '100% SPY.', risk: 'None.', data: 'SPY daily closes.', settings: { SPY: 1 }, book: 'early',
  },
];

// The algorithm for someone who has never read about one: four steps, and which of them each version changes. A test checks
// that every setting a version changes belongs to a step it says something about.
export const STEPS = [
  ['Read the trends', 'Every trading day, ten simple rules look at each of 25 funds: has its price been rising, over days, months and a year? Rules that have worked lately get more say.'],
  ['Share out the money', 'Funds that are rising get money. Jumpy funds get less, and funds that move together share one slice. No fund gets more than a quarter.'],
  ['Keep the swings steady', 'The whole account is moved toward cash when markets get rough. It aims for swings of about 10% a year, and never borrows.'],
  ['Trade rarely', 'About once a month it moves to the new amounts, and skips changes too small to matter. It never bets on a price falling.'],
];
const HALF = 'Each month it moves only half of the way to the new amounts, so it trades less and changes its mind more slowly.';
const EQUAL = 'The same ten rules, but each has the same say, however well it has worked lately.';
const STEP_CHANGES = {
  'tbill-cash': { 3: 'The same, but the money left in cash earns the interest on short-term US government debt. For the champion it earns nothing.' },
  'no-overlay': { 3: 'Switched off. The account is not moved toward cash when markets get rough. It still never borrows.' },
  carry: { 2: 'The same, but a fund that pays out less than short-term US government debt gets half as much.' },
  'yang-zhang': { 2: 'The same, but how jumpy a fund is gets measured from each day\'s opening, highest and lowest prices too, not only the last one.' },
  weekly: { 4: 'It moves to the new amounts every week instead of about once a month. It still skips changes too small to matter.' },
  kalman: { 1: 'An eleventh rule joins the ten. It tries to separate a fund\'s steady direction from day-to-day noise.' },
  'linear-trend': { 1: 'An eleventh rule joins the ten. It fits a straight line to the past year of prices and asks how clearly it slopes.' },
  'xs-tilt': { 2: 'The same, then leaned toward the funds that rose most over the past year and away from the weakest.' },
  'vol-12': { 3: 'The same, but it aims for slightly bigger swings: about 12% a year instead of 10%.' },
  'slow-only': { 1: 'Only seven of the ten rules are used. The three fastest are dropped, so it reacts more slowly.' },
  barbell: { 1: 'Only six of the ten rules are used: the fastest and the slowest. The ones in between are dropped.' },
  erc: { 2: 'Rising funds still get the money, but the shares are set so that each fund adds the same amount of risk.' },
  regime: { 2: 'The same, then each fund\'s share is raised or cut by its state: rising, falling, slipping or recovering. States that have paid better in the past get more.' },
  'es-overlay': { 3: 'The same, plus a second check: when the worst days of the past year were unusually bad, it moves further toward cash.' },
  advanced: { 1: 'An eleventh rule joins the ten. It tries to separate a fund\'s steady direction from day-to-day noise.', 2: 'Rising funds still get the money, but the shares are set so that each fund adds the same amount of risk.', 3: 'The same, plus a second check: when the worst days of the past year were unusually bad, it moves further toward cash.' },
  'core-satellite': { 2: 'Half of the money is spread evenly over all the funds and stays there. The other half follows the trends.', 3: 'Only the trend half is moved toward cash. That cash earns the interest on short-term US government debt.' },
  tranched: { 4: 'The money is split into four parts that trade on different days of the month, so one unlucky day matters less.' },
  'partial-trade': { 4: HALF },
  'equal-rules': { 1: EQUAL },
  'equal-partial': { 1: EQUAL, 4: HALF },
  'dd-brake': { 3: 'The same, plus a brake: once the account is more than 10% below its best value of the past year, everything it holds is cut, down to half at a 20% fall.' },
  aggressive: { 3: 'It aims for swings of about 50% a year. To get there it can borrow as much again as the account holds, paying interest, and put up to 60% in one fund.' },
};
/** The four steps for a version: [{ title, text, changed }]. Null for a benchmark, which follows no rules. */
export function stepsOf(s) {
  if (s.role === 'benchmark') return null;
  return STEPS.map(([title, text], i) => ({ title, text: STEP_CHANGES[s.id]?.[i + 1] || text, changed: !!STEP_CHANGES[s.id]?.[i + 1] }));
}

// Every setting in plain words. Each reader takes a version's full settings (the champion's with its own on top) and says
// what they come to; `differs` in describeSettings compares those words, so a setting nobody described fails the tests
// (test/ui-modules.test.js) instead of reaching the page as a code name.
const p0 = (x) => `${Math.round(x * 100)}%`;
const RULE_COUNT = 10;
const RULE_NAMES = { 'EWMAC 8/': '8/32-day crossover', 'EWMAC 16/64': '16/64-day crossover', 'EWMAC 32/128': '32/128-day crossover', 'Breakout 20': '20-day breakout', 'Breakout 80': '80-day breakout', 'Momentum 126': '126-day momentum', Reversal: '5-day reversal' };
const ruleSet = (m) => {
  const out = m.exclude || [], extra = [m.kalman && 'a Kalman-filter trend', m.lintrend && 'a straight-line trend'].filter(Boolean);
  if (out.length) return `${RULE_COUNT - out.length} of the ${RULE_COUNT}, without: ${out.map((r) => RULE_NAMES[r] || r).join(', ')}`;
  return extra.length ? `The ${RULE_COUNT}, plus ${extra.join(' and ')}` : `${RULE_COUNT} trend rules`;
};
const SETTINGS = [
  ['Signals', 'Trend rules used', (s) => ruleSet(s.model)],
  ['Signals', "Each rule's share", (s) => (s.model.weights === 'equal' ? 'The same for every rule' : 'Refit every 21 trading days on the past year')],
  ['Signals', 'Funds that pay less than T-bills', (s) => (s.carry ? `Position cut to ${p0(s.carryShrink)}` : 'Treated like any other')],
  ['Portfolio', 'Shares across funds', (s) => (s.weighting === 'erc' ? 'Every fund adds the same risk' : 'Equal share for each group of similar funds')],
  ['Portfolio', 'Lean toward the strongest funds', (s) => (s.xsTilt ? `Up to ${p0(s.xsTilt)} more for the strongest, ${p0(s.xsTilt)} less for the weakest` : 'None')],
  ['Portfolio', 'Buy-and-hold part', (s) => (s.core ? `${p0(s.core)} of the money, spread equally` : 'None')],
  ['Portfolio', 'Idle cash earns', (s) => (s.cash ? `The T-bill return (${s.cash})` : 'Nothing')],
  ['Risk', 'Target volatility, whole portfolio', (s) => `${p0(s.volTarget)} a year`],
  ['Risk', 'Target volatility, each fund', (s) => `${p0(s.assetVolTarget)} a year`],
  ['Risk', 'Volatility measured from', (s) => (s.model.volEstimator === 'yz' ? 'Open, high, low and closing prices' : 'Closing prices')],
  ['Risk', 'Most in one fund', (s) => `${p0(s.maxAsset)} of the money`],
  ['Risk', 'Most invested in total', (s) => (s.maxGross > 1 ? `${p0(s.maxGross)}, paying 5% a year on what is borrowed` : `${p0(s.maxGross)}, never borrows`)],
  ['Risk', 'Whole portfolio rescaled to its target', (s) => (s.riskOverlay === false ? 'No' : 'Yes')],
  ['Risk', 'Extra cut when bad days get worse', (s) => (s.esOverlay ? 'Yes' : 'No')],
  ['Risk', 'Cut after its own losses', (s) => (s.ddBrake ? 'Yes, from a 10% fall, down to half size at 20%' : 'No')],
  ['Risk', 'Size follows the market state', (s) => (s.regime ? 'Yes, from 0 to 1.5 times' : 'No')],
  ['Trading', 'Trades every', (s) => `${s.rebalance} trading days`],
  ['Trading', 'Days it trades on', (s) => (s.tranches > 1 ? `${s.tranches} sets of days, a part of the money on each` : 'One set of days')],
  ['Trading', 'Part of each change it trades', (s) => (s.tradeRate ? p0(s.tradeRate) : 'All of it')],
  ['Trading', 'Changes it skips', (s) => `Smaller than ${p0(s.buffer)} of the money`],
  ['Trading', 'Cost charged per trade', (s) => `${s.costBps} bps (${s.costBps} cents on $100)`],
];

/** A version's settings in plain words beside the champion's: [{ group, label, champion, value, differs }]. Null for a
 *  benchmark, which holds fixed weights and uses none of them. */
export function describeSettings(s) {
  if (s.role === 'benchmark') return null;
  const base = { model: {}, ...STRATEGIES[0].settings }, mine = s.id === CHAMPION_ID ? base : { ...base, ...s.settings, model: { ...s.settings.model } };
  return SETTINGS.map(([group, label, say]) => { const champion = say(base), value = say(mine); return { group, label, champion, value, differs: value !== champion }; });
}

export const byId = Object.fromEntries(STRATEGIES.map((s) => [s.id, s]));
export const ROLE_LABEL = { champion: 'Champion', challenger: 'Challenger', ablation: 'Ablation', benchmark: 'Benchmark' };

/** Days the paper record must hold before a book can be judged (the paper report's own threshold). */
export const MIN_PAPER_DAYS = 60;

/** The promotion rule's numbers, as shown on the site (a test checks they match promotion.js, which the page doesn't load). */
export const PROMOTION = { version: 'promote-4', declared: '2026-12-26', reviewEvery: 252, maxExtraDrawdown: 0.05 };

/**
 * Evaluation status, derived only from published records. Returns { key, label, tone, why }.
 * Paper verdicts are used once a book has MIN_PAPER_DAYS days; until then the honest label is "Insufficient
 * observations" (if it's being tracked) or "Experimental" (if it isn't yet). Benchmarks have no status.
 */
export function statusOf(s, { paper } = {}) {
  if (s.role === 'benchmark') return { key: 'benchmark', label: 'Benchmark', tone: 'neu', why: 'Reference portfolio; not evaluated.' };
  // No paper record at all (the file did not load): say so rather than call every version "Experimental".
  if (!paper) return { key: 'unavailable', label: 'Status unavailable', tone: 'neu', why: 'The paper record did not load, so no status can be shown. Reload the page to try again.' };
  const books = paper?.books || {}, entries = paper?.entries || [];
  if (!books[s.id]) return { key: 'experimental', label: 'Experimental', tone: 'warn', why: s.book === 'late' ? 'Pre-registered; its forward paper book has not started in the published record yet.' : 'Not in the published paper record.' };
  const days = bookedDays(entries, s.id);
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
    'es-overlay': { ...champ, esOverlay: true }, 'core-satellite': { ...champ, core: 0.5 }, advanced: { ...champ, weighting: 'erc', esOverlay: true, model: { kalman: true } },
    aggressive: { ...champ, volTarget: aggressiveVolTarget, maxGross: 2, maxAsset: 0.6 }, tranched: { ...champ, tranches: 4 }, 'partial-trade': { ...champ, tradeRate: 0.5 },
    'equal-rules': { ...champ, model: { weights: 'equal' } }, 'equal-partial': { ...champ, tradeRate: 0.5, model: { weights: 'equal' } }, 'dd-brake': { ...champ, ddBrake: true },
  };
  return map[id] ? JSON.parse(JSON.stringify(map[id])) : null;
}
