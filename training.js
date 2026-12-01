// Compass Training: the full 12-week academy (lessons, quizzes, practice links), XP and levels,
// and generators for skill drills. Pure logic and content, shared with tests.

/**
 * practice.code opens a console tool. Optional: scenario (Replay scenario id), strategy (Strategy Lab key), drill (drill id).
 */
export const COURSE = [
  {
    title: 'How markets work',
    goal: 'Know what you are buying, who you trade with, and what each order type does.',
    sections: [
      ['Stocks and exchanges', 'A share is a small piece of ownership in a company. Shares trade on exchanges such as the NYSE and Nasdaq, where buyers and sellers are matched in milliseconds. Your broker sends your order there. Prices move because the balance of buyers and sellers changes as people update their view of the company\'s future profits.'],
      ['Bid, ask and spread', 'The bid is the highest price a buyer will pay right now; the ask is the lowest price a seller will accept. The gap is the spread. Buying at the ask and selling at the bid costs you the spread every round trip, so busy, heavily traded stocks (tight spreads) are cheaper to trade than thin ones.'],
      ['Order types', 'A market order fills immediately at the best available price, but the price is not guaranteed. A limit order sets the worst price you accept and may not fill. A stop order turns into a market order when price touches your level; traders use it to cap losses. A stop does not guarantee your price: if the stock opens far below it, you are filled at the open.'],
    ],
    quiz: [
      { q: 'You want to buy, but only at $50 or less. Which order?', o: ['Market order', 'Limit order at $50', 'Stop order at $50'], a: 1, why: 'A limit order sets the worst price you will accept. It might not fill, but it never pays more than $50.' },
      { q: 'The bid is $99.95 and the ask is $100.05. What is the spread?', o: ['$0.10', '$100.00', '$0.05'], a: 0, why: 'Spread = ask - bid = $0.10. You pay it every time you buy at the ask and sell at the bid.' },
      { q: 'Your stop is at $90 and bad news makes the stock open at $82. What happens?', o: ['You sell at exactly $90', 'Your stop is skipped', 'You sell near $82, the open'], a: 2, why: 'A stop becomes a market order once triggered. After a gap, the first available price is the open, so the loss is bigger than planned.' },
    ],
    practice: { text: 'Place a market, a limit and a stop order in the paper account, then cancel the limit.', code: 'TRADE' },
  },
  {
    title: 'Reading charts',
    goal: 'Read a candlestick chart, pick a timeframe, and find support and resistance.',
    sections: [
      ['Candles', 'Each candle shows one period. The body runs from open to close: green if it closed higher, red if lower. The wicks show the high and low. A long lower wick means sellers pushed price down but buyers pushed it back up before the close.'],
      ['Timeframes', 'The same stock can be in an uptrend on a daily chart and a downtrend on a 5-minute chart. Pick the timeframe that matches how long you plan to hold, and check one step higher for context (for example, the weekly trend for a daily trade).'],
      ['Support and resistance', 'Support is a price area where buying has repeatedly stopped declines; resistance is where selling has repeatedly capped rallies. They are zones, not exact lines. When resistance breaks, it often becomes support, because traders who missed the breakout buy the retest.'],
    ],
    quiz: [
      { q: 'A candle opens at $10, trades to $12 and $9, and closes at $11. What color is the body?', o: ['Green: it closed above the open', 'Red: it fell to $9', 'No body: it had a wide range'], a: 0, why: 'Color depends only on close vs open. $11 is above $10, so it is a green (up) candle.' },
      { q: 'You plan to hold for several weeks. Which chart should be your main view?', o: ['1-minute', 'Daily', 'Tick chart'], a: 1, why: 'Match the chart to your holding period. Daily candles show the swings that matter over weeks.' },
      { q: 'A stock breaks above resistance at $50, then dips back to $50. What often happens?', o: ['$50 acts as support', '$50 no longer matters', 'The stock must fall below $45'], a: 0, why: 'Old resistance often becomes new support once broken. It is a tendency, not a rule, so you still need a stop.' },
    ],
    practice: { text: 'Open a chart and switch between 1D, 6M and 5Y. Find one level the price reacted to at least twice.', code: 'GP' },
  },
  {
    title: 'Trend and structure',
    goal: 'Tell an uptrend from a downtrend or a range, and trade with the trend.',
    sections: [
      ['Highs and lows', 'An uptrend makes higher highs and higher lows. A downtrend makes lower highs and lower lows. A range bounces between roughly the same high and low. The trend ends when the pattern breaks, for example an uptrend that makes its first lower low.'],
      ['Moving averages', 'A moving average smooths price over a set number of periods. Price above a rising 50-day average is a simple definition of an uptrend. The golden cross (50-day crossing above the 200-day) is a slower, widely watched trend signal.'],
      ['Why trend matters', 'Most beginner losses come from fighting the trend: buying every dip in a falling stock, or shorting a strong one. Trading in the direction of the bigger trend gives each setup a tailwind.'],
    ],
    quiz: [
      { q: 'Highs: 50, 54, 58. Lows: 45, 48, 52. What is the trend?', o: ['Uptrend', 'Downtrend', 'Range'], a: 0, why: 'Both highs and lows are rising: the definition of an uptrend.' },
      { q: 'Price is below a falling 50-day average. What is the simple read?', o: ['Uptrend', 'Downtrend', 'No information'], a: 1, why: 'Below a falling average means sellers are in control on that timeframe.' },
      { q: 'A stock in a long downtrend drops another 5% today. Beginners most often...', o: ['Short it with a huge position', 'Buy the dip, fighting the trend', 'Ignore it'], a: 1, why: 'Buying dips in a downtrend is the classic beginner mistake. The 2022 bear market replay shows how many bounces fail.' },
    ],
    practice: { text: 'Run 10 rounds of the Trend reading drill, then replay the 2022 bear market and count failed bounces.', code: 'DRILL', drill: 'trend' },
  },
  {
    title: 'Risk first',
    goal: 'Size every trade so one loss can never hurt you badly.',
    sections: [
      ['The 1% rule', 'Decide your stop before you enter, then size the position so that hitting the stop loses about 1% of your account. Shares = (account x risk %) / (entry - stop). With $100,000, a $50 entry and a $48 stop, risk is $1,000 and the stop is $2 away, so you buy 500 shares.'],
      ['R-multiples', 'Call the amount you risk on a trade 1R. A trade that makes three times your risk is +3R; a stopped-out trade is -1R. Thinking in R lets you compare trades of any size and see whether your winners pay for your losers.'],
      ['Why it works', 'At 1% risk, ten losses in a row cost about 10% of the account. At 10% risk, the same streak wipes out about two thirds of it, and you need a 200% gain to get back. Losing streaks happen to every trader, so survival comes first.'],
    ],
    quiz: [
      { q: '$50,000 account, 1% risk, entry $40, stop $38. How many shares?', o: ['250', '500', '1,250'], a: 0, why: 'Risk = $500. Distance = $2. 500 / 2 = 250 shares.' },
      { q: 'You risked $200 and made $600. What is the trade in R?', o: ['+1R', '+3R', '+6R'], a: 1, why: '$600 / $200 = 3, so +3R.' },
      { q: 'After a 50% loss, what gain gets you back to even?', o: ['50%', '75%', '100%'], a: 2, why: 'Half the money must double to get back. Losses hurt more than equal-sized gains help.' },
    ],
    practice: { text: 'Get 8 of 10 right in the Position sizing drill.', code: 'DRILL', drill: 'sizing' },
  },
  {
    title: 'Momentum and volatility',
    goal: 'Use a few indicators as clues, not commands.',
    sections: [
      ['RSI and MACD', 'RSI measures recent gains vs losses on a 0 to 100 scale. MACD compares a fast and a slow average to show momentum changing. Both lag price, because they are built from it. They are most useful for confirming what the chart already shows.'],
      ['Volatility: ATR and Bollinger Bands', 'Average True Range (ATR) is the typical daily range, in dollars. It helps set stops outside normal noise: a stop closer than one ATR is likely to be hit by random movement. Bollinger Bands sit two standard deviations around a 20-day average and widen when volatility rises.'],
      ['Less is more', '"Overbought" does not mean "about to fall"; strong stocks can stay overbought for months. Pick at most three indicators that measure different things (trend, momentum, volatility) and ignore the rest.'],
    ],
    quiz: [
      { q: 'RSI(14) is 78 on a stock in a strong uptrend. What does that tell you?', o: ['It must fall soon', 'Momentum is strong; it can stay high', 'Short it now'], a: 1, why: 'Overbought readings are common in strong trends. Strategy Lab\'s RSI 30/70 test shows how often the textbook rule fails.' },
      { q: 'A stock\'s ATR is $3. Your stop is $0.50 below your entry. What is the risk?', o: ['Normal noise will likely stop you out', 'The stop is ideal', 'ATR is unrelated to stops'], a: 0, why: 'With a $3 typical range, a $0.50 stop is well inside normal movement.' },
      { q: 'Why add more indicators carefully?', o: ['They all measure different things', 'Most are built from the same prices and repeat each other', 'More indicators always improve results'], a: 1, why: 'Many indicators are transformations of the same closes. Stacking them adds confidence, not information.' },
    ],
    practice: { text: 'In Strategy Lab, compare the RSI 30/70 rule and Connors RSI-2 on SPY. Which beat buy-and-hold?', code: 'BT', strategy: 'rsiRev' },
  },
  {
    title: 'Pick one setup',
    goal: 'Write exact rules for one setup, so you can test and repeat it.',
    sections: [
      ['A setup is a recipe', 'A setup is a situation you can describe precisely: "In an uptrend (price above a rising 50-day average), buy when price pulls back to the 20-day average and makes a higher close. Stop below the pullback low. Sell at +2R or if price closes below the 50-day."'],
      ['Pullbacks vs breakouts', 'Pullback setups buy weakness inside an uptrend: better prices, but sometimes the trend is ending. Breakout setups buy strength through resistance: you pay up, but the move often continues. Both work for some traders; doing both badly is worse than doing one well.'],
      ['If you can\'t test it, you can\'t trust it', 'Vague rules ("buy when it looks strong") can\'t be tested and change with your mood. Exact rules can be backtested, journaled and improved.'],
    ],
    quiz: [
      { q: 'Which is a testable rule?', o: ['Buy when the chart looks bullish', 'Buy when the close is above the 20-day high', 'Buy stocks with good vibes'], a: 1, why: 'Only the 20-day high rule is exact enough for a computer, or you on a bad day, to apply the same way each time.' },
      { q: 'What is the main risk of a pullback setup?', o: ['Paying a high price', 'The pullback is really the start of a downtrend', 'It never triggers'], a: 1, why: 'Buying weakness means sometimes you buy the first leg of a reversal. Your stop handles that.' },
      { q: 'Every setup needs at least...', o: ['An entry, a stop and an exit rule', 'An entry only', 'A price target from social media'], a: 0, why: 'Entry, stop and exit together define the risk and the plan.' },
    ],
    practice: { text: 'Build your own rule in Strategy Lab (entry and exit) and run it.', code: 'BT', strategy: 'custom' },
  },
  {
    title: 'Backtesting',
    goal: 'Test a rule on the past honestly, and spot results that are too good to be true.',
    sections: [
      ['Honest testing', 'A fair backtest only uses information available at the time (no lookahead), includes trading costs, and covers different market conditions. Compass decides at the close and fills at the next open for exactly this reason.'],
      ['Overfitting', 'If you tweak settings until the past looks great, you are fitting noise. That is why Strategy Lab splits the period: tune on the first 70% if you like, but judge only on the last 30%. Results that fade on newer data are a warning sign.'],
      ['Enough trades, enough stocks', 'Fewer than about 30 trades can be luck. A rule that only works on one stock probably isn\'t a rule. Use "Test on 10 stocks" to check robustness, and always compare with buy-and-hold.'],
    ],
    quiz: [
      { q: 'A strategy made 400% on one stock with 6 trades. What is the honest conclusion?', o: ['It is proven', 'Too few trades on one stock to judge', 'Use it with your whole account'], a: 1, why: 'Six trades on one stock can easily be luck. Test more stocks and more time.' },
      { q: 'It beat buy-and-hold in the first 70% but lagged in the last 30%. This suggests...', o: ['Overfitting or luck', 'It is improving', 'Nothing'], a: 0, why: 'Edge that disappears on unseen data is the classic sign of overfitting.' },
      { q: 'Why does Compass fill at the next day\'s open, not the same close?', o: ['It is cheaper', 'To avoid using information you would not have had in time', 'Exchanges require it'], a: 1, why: 'You can only know the close after it happens, so the earliest realistic fill is the next open.' },
    ],
    practice: { text: 'Run the golden cross on SPY, read the in-sample vs out-of-sample check, then press Test on 10 stocks.', code: 'BT', strategy: 'smaCross' },
  },
  {
    title: 'Journaling and psychology',
    goal: 'Judge your process, not single outcomes, and catch tilt early.',
    sections: [
      ['Process over outcome', 'A good trade can lose money and a bad trade can make it. Judge each trade by whether you followed your rules. Over many trades, good process is what produces results.'],
      ['The journal', 'For every trade, write the setup, why you took it, your stop and target, and how you felt. Review weekly. Patterns appear fast: a time of day you always lose, or a setup you take out of boredom.'],
      ['Tilt', 'Tilt is trading emotionally after losses: bigger size, revenge trades, moving stops. Rules like a daily loss limit and a cool-off button exist because willpower is weakest exactly when you need it.'],
    ],
    quiz: [
      { q: 'You broke your rules and the trade made money. How should you grade it?', o: ['Good trade: it made money', 'Bad trade: lucky outcome, broken process', 'Doesn\'t matter'], a: 1, why: 'Rewarding rule-breaking with a "good" grade teaches the habit that eventually causes a big loss.' },
      { q: 'You lost three trades in a row and want to double size to win it back. This is...', o: ['Smart averaging', 'Tilt', 'Risk management'], a: 1, why: 'Raising size to recover losses is textbook tilt. Hit cool-off in RISK instead.' },
      { q: 'What makes a journal useful?', o: ['Only logging winners', 'Writing the reason and plan before each trade and reviewing weekly', 'Logging P&L only'], a: 1, why: 'Reasons and plans recorded before the outcome are what let you find patterns honestly.' },
    ],
    practice: { text: 'Make 3 paper trades with a note on each, then open your journal and read your stats.', code: 'JRNL' },
  },
  {
    title: 'Paper trading at real pace',
    goal: 'Follow your rules under time pressure, candle by candle.',
    sections: [
      ['Why replay', 'Looking at an old chart, the answer is obvious. Stepping forward one candle at a time hides the future, so you feel the uncertainty real traders feel. Mystery mode also hides the name and dates, so memory can\'t help.'],
      ['Set rules before you start', 'Before each session, write your entry rule, stop rule, size and daily loss limit. During the session, only follow them. Afterward, compare yourself with buy-and-hold and read the coaching notes.'],
      ['Volume of practice', 'Aim for 30+ sessions before judging yourself. Count how often you followed your rules, not just how often you made money.'],
    ],
    quiz: [
      { q: 'Why use Mystery mode?', o: ['It is harder to lose', 'It stops hindsight about the stock and dates', 'It shows future prices'], a: 1, why: 'If you recognize the stock or date, you know the ending. Mystery mode removes that bias.' },
      { q: 'You beat buy-and-hold in a replay by ignoring your stop once. What do you log?', o: ['A success', 'A rule break, even though it worked', 'Nothing'], a: 1, why: 'Logging rule breaks is the only way to stop them before they cost real money.' },
      { q: 'Before a replay session you should write down...', o: ['Your entry, stop, size and loss limit', 'Nothing; react to the chart', 'Your profit target for the day'], a: 0, why: 'Rules decided calmly beforehand are the ones you can actually follow under pressure.' },
    ],
    practice: { text: 'Replay the COVID-19 crash with a written plan, then do 2 Mystery replays.', code: 'REPLAY', scenario: 'covid' },
  },
  {
    title: 'Going live small',
    goal: 'Move to real money only with tiny size and the same rules.',
    sections: [
      ['When you\'re ready', 'A reasonable bar: 30+ paper trades following your rules, positive expectancy in your journal, and no rule breaks in the last 10 trades. Readiness is about process, not a hot streak.'],
      ['Tiny size', 'Real money feels different. Start with a fraction of your paper size, so the emotions are real but the losses are small. Increase size only after another stretch of following your rules.'],
      ['Costs and reality', 'Real fills are worse than paper: spreads, slippage, and orders that don\'t fill. Compare live results with paper and expect some gap. Taxes and fees also reduce returns.'],
    ],
    quiz: [
      { q: 'You made 6 winning paper trades in a row. Ready for full size?', o: ['Yes', 'No: 6 trades is a streak, not a track record', 'Only on Fridays'], a: 1, why: 'Short streaks are mostly luck. Look for 30+ trades with positive expectancy and clean rule-following.' },
      { q: 'Why start live trading with tiny size?', o: ['Brokers require it', 'To learn real-money emotions while losses stay small', 'Small trades make more money'], a: 1, why: 'The point is to experience real pressure cheaply.' },
      { q: 'Live results are usually a little worse than paper because of...', o: ['Spreads, slippage and missed fills', 'Bad luck only', 'Nothing, they are the same'], a: 0, why: 'Paper fills are idealized; real markets add frictions.' },
    ],
    practice: { text: 'Check the Expectancy drill until you can judge a strategy\'s edge in seconds, then review RISK limits.', code: 'DRILL', drill: 'expect' },
  },
  {
    title: 'Review',
    goal: 'Use your data to cut what doesn\'t work.',
    sections: [
      ['Expectancy', 'Expectancy = win rate x average win - loss rate x average loss. A 40% win rate is fine if winners average 2.5R; a 70% win rate loses money if winners are small and losers large. Your journal computes this for you.'],
      ['Cut the worst', 'Sort trades by setup, time of day and day of week. Removing your single worst category often improves results more than adding anything new.'],
      ['Beware small samples', 'Don\'t cut a setup after five losses or crown one after five wins. Keep collecting until each category has enough trades to mean something.'],
    ],
    quiz: [
      { q: 'Win rate 40%, average win 2.5R, average loss 1R. Expectancy?', o: ['+0.4R per trade', '-0.2R per trade', '0R'], a: 0, why: '0.4 x 2.5 - 0.6 x 1 = 1.0 - 0.6 = +0.4R.' },
      { q: 'Win rate 70%, average win 0.3R, average loss 1R. Expectancy?', o: ['Positive', 'Negative', 'Zero'], a: 1, why: '0.7 x 0.3 - 0.3 x 1 = 0.21 - 0.30 = -0.09R. A high win rate can still lose money.' },
      { q: 'What usually helps most in a review?', o: ['Adding three new indicators', 'Cutting your worst-performing setup or time of day', 'Trading more'], a: 1, why: 'Removing a reliable leak is the quickest improvement.' },
    ],
    practice: { text: 'Open your journal stats and run 10 rounds of the Expectancy drill.', code: 'DRILL', drill: 'expect' },
  },
  {
    title: 'Expand carefully',
    goal: 'Write version 2 of your plan and grow one step at a time.',
    sections: [
      ['Version 2', 'Rewrite your trading plan with what the data showed: which setup, which conditions, what size, what daily limit, and what you will not trade. Keep it to one page.'],
      ['One new thing at a time', 'Add a second setup or a new market only after the first is stable. If you change several things at once, you won\'t know which change helped or hurt.'],
      ['Options and leverage', 'Options and leverage magnify both gains and losses. Learn them on paper first, keep the same risk-per-trade rule, and remember that buying options means paying for time that runs out.'],
    ],
    quiz: [
      { q: 'You want to add a breakout setup to your pullback setup. Best approach?', o: ['Add it at full size right away', 'Test it on paper and in Strategy Lab first, then add it small', 'Replace everything'], a: 1, why: 'New setups go through the same test-then-small path as your first one.' },
      { q: 'Why change one thing at a time?', o: ['So you can tell what caused the change in results', 'It is required by law', 'It isn\'t important'], a: 0, why: 'Several changes at once make your results impossible to interpret.' },
      { q: 'Leverage of 2x on a stock that falls 30% means...', o: ['A 30% loss', 'A 60% loss', 'A 15% loss'], a: 1, why: 'Leverage multiplies the move: 2 x 30% = 60%, before fees and interest.' },
    ],
    practice: { text: 'Replay the April 2025 tariff shock using your version 2 rules.', code: 'REPLAY', scenario: 'tariff2025' },
  },
];

export const QUIZ_PASS = 2; // correct answers needed out of 3

export function gradeQuiz(week, answers) {
  const quiz = COURSE[week]?.quiz || [];
  const right = quiz.reduce((n, q, i) => n + (Number(answers[i]) === q.a ? 1 : 0), 0);
  return { right, total: quiz.length, passed: right >= Math.min(QUIZ_PASS, quiz.length) };
}

// ------------------------------------------------------------------ XP and levels
export const XP = { quizPass: 100, quizPerfect: 50, practice: 50, drillRight: 10 };
export const LEVELS = [
  [0, 'Rookie'], [200, 'Apprentice'], [600, 'Trader'], [1200, 'Strategist'], [2000, 'Pro'], [3000, 'Master'],
];

export function newTraining() { return { xp: 0, weeks: {}, drills: {} }; }

export function levelFor(xp) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1][0]) i++;
  const [base, name] = LEVELS[i];
  const next = LEVELS[i + 1]?.[0] ?? null;
  return { n: i + 1, name, base, next, pct: next ? (xp - base) / (next - base) : 1 };
}

/** Record a quiz attempt; XP is only awarded the first time each reward is earned. Returns XP gained. */
export function recordQuiz(t, week, result) {
  const w = (t.weeks[week] ||= { best: 0, passed: false, perfect: false, practiced: false });
  let gain = 0;
  w.best = Math.max(w.best, result.right);
  if (result.passed && !w.passed) { w.passed = true; gain += XP.quizPass; }
  if (result.right === result.total && !w.perfect) { w.perfect = true; gain += XP.quizPerfect; }
  t.xp += gain;
  return gain;
}

export function recordPractice(t, week) {
  const w = (t.weeks[week] ||= { best: 0, passed: false, perfect: false, practiced: false });
  if (w.practiced) return 0;
  w.practiced = true;
  t.xp += XP.practice;
  return XP.practice;
}

export function recordDrill(t, drill, correct) {
  const d = (t.drills[drill] ||= { n: 0, right: 0, streak: 0, best: 0 });
  d.n++;
  if (correct) { d.right++; d.streak++; d.best = Math.max(d.best, d.streak); t.xp += XP.drillRight; return XP.drillRight; }
  d.streak = 0;
  return 0;
}

export const weekDone = (t, i) => !!(t.weeks[i]?.passed && t.weeks[i]?.practiced);
export function nextWeek(t) {
  const i = COURSE.findIndex((_, k) => !weekDone(t, k));
  return i === -1 ? null : i;
}

// ------------------------------------------------------------------ drills
/** Small seeded RNG (mulberry32), so drills are testable. */
export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

/** Shares so that hitting the stop loses riskPct of the account, capped so the position fits the account. */
export function positionSize({ account, riskPct, entry, stop }) {
  const perShare = Math.abs(entry - stop);
  if (!(perShare > 0) || !(entry > 0) || !(account > 0)) return { shares: 0, risk: 0, value: 0, capped: false };
  const risk = account * (riskPct / 100);
  let shares = Math.floor(risk / perShare);
  let capped = false;
  if (shares * entry > account) { shares = Math.floor(account / entry); capped = true; }
  return { shares, risk: shares * perShare, value: shares * entry, capped, perShare };
}

export function sizingQuestion(r) {
  const account = pick(r, [10000, 25000, 50000, 100000]);
  const riskPct = pick(r, [0.5, 1, 1, 2]);
  const entry = Math.round((15 + r() * 285) * 100) / 100;
  const dist = pick(r, [0.03, 0.04, 0.05, 0.06, 0.08, 0.1]);
  const stop = Math.round(entry * (1 - dist) * 100) / 100;
  return { account, riskPct, entry, stop, answer: positionSize({ account, riskPct, entry, stop }) };
}

export function checkSizing(qn, shares) {
  const want = qn.answer.shares;
  const tol = Math.max(1, Math.round(want * 0.02));
  return Math.abs(Number(shares) - want) <= tol;
}

export const expectancy = (winRate, avgWin, avgLoss) => winRate * avgWin - (1 - winRate) * avgLoss;

export function expectancyQuestion(r) {
  for (;;) {
    const winRate = pick(r, [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75]);
    const avgWin = pick(r, [0.3, 0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3]);
    const e = expectancy(winRate, avgWin, 1);
    if (Math.abs(e) >= 0.05) return { winRate, avgWin, avgLoss: 1, e, answer: e > 0 ? 'pos' : 'neg' };
  }
}

/**
 * Label the trend of bars[end-n+1 .. end]: compares total drift with typical noise.
 * Returns 'up' | 'down' | 'range'.
 */
export function trendLabel(bars, end, n = 60) {
  const w = bars.slice(end - n + 1, end + 1).map((b) => b.c);
  if (w.length < n) return null;
  const rets = w.slice(1).map((c, i) => Math.log(c / w[i]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length) || 1e-9;
  const t = (mean * rets.length) / (sd * Math.sqrt(rets.length));
  if (t > 1.2) return 'up';
  if (t < -1.2) return 'down';
  if (Math.abs(t) < 0.5) return 'range';
  return null; // ambiguous: skipped by the drill
}

/** Pick a window with a clear label. Prefers the requested label so rounds are balanced. */
export function trendQuestion(r, bars, n = 60) {
  const want = pick(r, ['up', 'down', 'range']);
  let fallback = null;
  for (let tries = 0; tries < 400; tries++) {
    const end = n + Math.floor(r() * (bars.length - n - 1));
    const label = trendLabel(bars, end, n);
    if (!label) continue;
    const q = { end, label, window: bars.slice(end - n + 1, end + 1) };
    if (label === want) return q;
    fallback ||= q;
  }
  return fallback;
}

export const DRILLS = {
  sizing: { name: 'Position sizing', desc: 'Work out how many shares to buy so a stop-out costs exactly your risk.' },
  trend: { name: 'Trend reading', desc: 'Look at 60 days of a mystery chart: uptrend, downtrend or range?' },
  expect: { name: 'Expectancy', desc: 'Given a win rate and average win, does the strategy make or lose money over time?' },
  calc: { name: 'Position calculator', desc: 'A tool, not a drill: size a real paper trade from your account and risk rule.' },
};
