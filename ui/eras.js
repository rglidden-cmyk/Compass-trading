// "Money keeps changing shape": a paper strip of hand-drawn plates on how trading, currency and payments changed,
// from the first stamped coins to phone payments and today's thousand-backtest afternoons.
// The people are drawn here from simple parts in a two-colour print style (the colour sits a little off the ink line,
// like a misregistered print). Each drawing sketches itself in the first time it comes into view. Heads and eyes turn
// toward the pointer; a plate lifts toward the mouse, and hovering it makes it act out its moment. On wide screens the strip moves sideways as you scroll and can be dragged; otherwise it is a normal
// horizontal scroller. With reduced motion everything is still.
import { spring, frameDt } from './spring.js';

const INK = '#1d1a16', PAPER = '#F6F0E2', BLUE = '#3567a0', PEACH = '#E8774F', GOLD = '#D9A441', GREEN = '#7d9a6a', DARK = '#2b2622';
const f1 = (v) => Math.round(v * 10) / 10;

const ln = (d, w = 1.7, extra = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
/** A filled shape printed in two passes: colour nudged off the ink outline. */
const print = (d, c, w = 1.6) => `<path d="${d}" fill="${c}" transform="translate(2.4 2)"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const solid = (d, c, w = 1.6) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
const ground = (y = 172) => ln(`M14 ${y}c40 -1.5 70 1 110 0s80 1.2 122 -0.5`, 1.4);

const HATS = {
  band: (y, f) => ln(`M-9.4 ${y - 3}q9.4 -3 18.8 0`, 2.2) + ln(`M${-9 * f} ${y - 3}l${-5 * f} 6`, 1.4),
  futou: (y) => solid(`M-8 ${y - 6}v-9h16v9z`, DARK) + ln(`M-8 ${y - 9}h-15M8 ${y - 9}h15`, 1.8),
  broad: (y) => solid(`M-15 ${y - 7}q15 -5 30 0q-15 4 -30 0z`, DARK, 1.3) + solid(`M-7 ${y - 8}q0 -11 7 -11q7 0 7 11z`, DARK, 1.3),
  tricorn: (y) => solid(`M-14 ${y - 8}q14 6 28 0l-4 -9q-10 -4 -20 0z`, DARK, 1.3),
  bowler: (y) => solid(`M-8 ${y - 7}q0 -12 8 -12q8 0 8 12z`, DARK, 1.3) + ln(`M-12 ${y - 7}q12 -2 24 0`, 2),
  cap: (y, f) => solid(`M-9.5 ${y - 3}q0 -12 9.5 -12q9.5 0 9.5 12z`, BLUE, 1.3) + ln(`M${9 * f} ${y - 4}l${7 * f} 1`, 2.2),
  hood: (y) => `<path d="M-13 ${y + 10}q-3 -26 13 -27q16 1 13 27" fill="${DARK}" stroke="${INK}" stroke-width="1.4"/>`,
  bun: (y, f) => `<circle cx="${-7 * f}" cy="${y - 10}" r="5" fill="${INK}"/>`,
};

/**
 * One person. Coordinates are local: feet at (0,0), y up is negative, x positive is the way they face (f = 1 right,
 * -1 left). arms = [back arm, front arm], each [elbowX, elbowY, handX, handY]; an arm may carry `act` (a CSS class
 * that animates it on hover) and `hold` (SVG drawn in the hand's frame, the hand at 0,0).
 */
function person({ x, y = 172, s = 1, f = 1, coat = BLUE, hat = '', sit = false, arms = [], ruff = false, under = '' }) {
  const hip = sit ? -40 : -48, sh = sit ? -80 : -90, hy = sh - 16;
  const X = (v) => f1(v * f);
  let g = '';
  g += sit
    ? ln(`M${X(-3)} ${hip}L${X(14)} ${hip - 1}L${X(15)} -1l${X(6)} 0M${X(4)} ${hip + 2}L${X(19)} ${hip + 1}L${X(21)} -1l${X(6)} 0`, 2.3)
    : ln(`M${X(-4)} ${hip}L${X(-6)} -1l${X(6)} 0M${X(4)} ${hip}L${X(6)} -1l${X(6)} 0`, 2.3);
  g += print(`M${X(-11)} ${sh + 2}Q0 ${sh - 3} ${X(11)} ${sh + 2}L${X(14)} ${hip + (sit ? 0 : 4)}Q0 ${hip + (sit ? 3 : 8)} ${X(-14)} ${hip + (sit ? 0 : 4)}Z`, coat);
  g += under;
  g += ln(`M0 ${sh - 1}V${hy + 8}`, 2);
  if (ruff) g += `<ellipse cx="0" cy="${sh - 1}" rx="10" ry="3.6" fill="${PAPER}" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2.2 1.4"/>`;
  arms.forEach((a, i) => {
    if (!a) return;
    const [ex, ey, hx, hy2] = a, sx = (i === 0 ? -10 : 10), sy = sh + 3;
    const hand = (a.hold ? `<g transform="translate(${X(hx)} ${hy2}) scale(${f} 1)">${a.hold}</g>` : '')
      + `<circle cx="${X(hx)}" cy="${hy2}" r="2.7" fill="${PAPER}" stroke="${INK}" stroke-width="1.3"/>`;
    if (!a.act) { g += `<g>${ln(`M${X(sx)} ${sy}L${X(ex)} ${ey}L${X(hx)} ${hy2}`, 2.4)}${hand}</g>`; return; }
    // An arm that moves turns at the shoulder, and its forearm (with the hand and anything held) bends at the elbow, so
    // it stays joined to the body (verify.css sets the motion). Each pivot is the joint in this figure's own
    // coordinates: an SVG element turns about a transform-origin read in the coordinate system it is drawn in, which
    // here is the figure's (after its translate and scale), not the whole picture's.
    const pin = (px, py) => `transform-origin:${X(px)}px ${py}px`;
    g += `<g class="arm ${a.act}" style="${pin(sx, sy)};--f:${f}">${ln(`M${X(sx)} ${sy}L${X(ex)} ${ey}`, 2.4)}`
      + `<g class="fore" style="${pin(ex, ey)}">${ln(`M${X(ex)} ${ey}L${X(hx)} ${hy2}`, 2.4)}${hand}</g></g>`;
  });
  const hatFn = HATS[hat];
  const behind = hat === 'hood' ? hatFn(hy, f) : hat === 'bun' ? hatFn(hy, f) : '';
  const head = behind
    + `<circle cx="0" cy="${hy}" r="9.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>`
    + (hat === 'hood' ? '' : `<path d="M-9.6 ${hy - 1}Q-9 ${hy - 12} 0 ${hy - 11}Q9 ${hy - 12} 9.6 ${hy - 1}Q${X(3)} ${hy - 7} ${X(-9.6)} ${hy - 1}Z" fill="${INK}"/>`)
    + `<g class="ey"><circle cx="${X(-1.6)}" cy="${hy + 1}" r="1.15" fill="${INK}"/><circle cx="${X(4.4)}" cy="${hy + 1}" r="1.15" fill="${INK}"/></g>`
    + ln(`M${X(0)} ${hy + 5}q${X(2)} 1.4 ${X(4)} 0`, 1.1)
    + (hatFn && hat !== 'hood' && hat !== 'bun' ? hatFn(hy, f) : '');
  g += `<g class="hd">${head}</g>`;
  return `<g class="person" transform="translate(${x} ${y}) scale(${s})">${g}</g>`;
}

/** Tiny seeded generator, so the drawings come out the same on every load. */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const coin = (cx, cy, r = 6, mark = true) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${GOLD}" stroke="${INK}" stroke-width="1.2"/>` + (mark ? ln(`M${cx - r * 0.4} ${cy + r * 0.2}q${r * 0.4} ${-r * 0.7} ${r * 0.8} 0`, 1) : '');
const cash = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="5.5" fill="#8b8b83" stroke="${INK}" stroke-width="1.1"/><rect x="${cx - 1.6}" y="${cy - 1.6}" width="3.2" height="3.2" fill="${PAPER}" stroke="${INK}" stroke-width=".8"/>`;

const ERAS = [
  {
    year: 'c. 600 BCE', place: 'Lydia, today’s western Turkey', title: 'Money gets a stamp',
    body: 'Some of the first coins are struck from electrum, a natural mix of gold and silver. A stamp stands in for weighing every piece.',
    alt: 'Drawing: a coin maker raises a hammer over an anvil, a pile of stamped coins at their feet.',
    draw: () => ground()
      + solid('M130 112h46v10h-11v38h9v12h-42v-12h9v-38h-11z', '#9a9a92') + `<ellipse cx="150" cy="110" rx="7" ry="2.6" fill="${GOLD}" stroke="${INK}" stroke-width="1.2"/>`
      + coin(40, 166) + coin(52, 167) + coin(46, 159) + coin(60, 162, 5)
      + person({ x: 95, coat: PEACH, hat: 'band', arms: [[14, -66, 44, -60], Object.assign([22, -104, 28, -122], { act: 'act-hammer', hold: ln('M-3 4L13 -12', 2.4) + solid('M9 -20l10 10l5 -5l-10 -10z', '#6d6d66', 1.3) })] }),
  },
  {
    year: '1020s', place: 'Sichuan, China', title: 'Paper you can trust',
    body: 'Iron coins are heavy, so merchants trade paper notes called jiaozi. The Song government takes them over and issues them as state money.',
    alt: 'Drawing: an official in a winged hat holds up a tall paper banknote with a red seal; strings of heavy iron coins lie beside them.',
    draw: () => ground()
      + [cash(28, 166), cash(40, 166), cash(52, 166), cash(34, 157), cash(46, 157), cash(40, 148)].join('') + ln('M40 141V170', 1)
      + person({ x: 100, coat: BLUE, hat: 'futou', arms: [[14, -68, 30, -74], [22, -84, 34, -100]] })
      + `<g class="act-note" style="transform-box:fill-box;transform-origin:50% 100%">${solid('M130 54h42v66h-42z', PAPER, 1.6)}${ln('M134 58h34v58h-34z', 0.9)}<rect x="152" y="96" width="12" height="12" fill="${PEACH}" transform="rotate(-4 158 102)"/>${ln('M140 64v26M146 64v20M152 64v26M158 64v14M164 64v22', 1.3)}</g>`,
  },
  {
    year: '1602', place: 'Amsterdam', title: 'A slice of a company',
    body: 'The Dutch East India Company sells shares to the public, and people start buying and selling them from each other in Amsterdam.',
    alt: 'Drawing: a merchant in a broad hat and ruff collar holds up a share certificate on a quay; a three-masted ship sails behind.',
    draw: () => {
      const ship = `<g class="act-bob">${solid('M150 128h88l-12 16h-66z', DARK, 1.4)}${ln('M170 128V70M196 128V60M220 128V78', 1.6)}`
        + print('M172 74q14 12 0 22zM172 100q16 12 0 24z', PAPER) + print('M198 64q18 14 0 26zM198 94q20 14 0 30z', PAPER) + print('M222 82q12 10 0 20zM222 106q12 9 0 18z', PAPER)
        + `<path d="M196 60l12 4-12 4z" fill="${PEACH}"/></g>`;
      return ln('M128 146q12 -4 24 0t24 0t24 0t24 0t24 0', 1.2) + ln('M140 156q10 -3 20 0t20 0t20 0t20 0', 1) + ship + ground()
        + person({ x: 82, coat: DARK, hat: 'broad', ruff: true, arms: [[12, -64, 20, -52], Object.assign([20, -82, 30, -98], { act: 'act-wave', hold: solid('M2 -18h20v24h-20z', PAPER, 1.3) + ln('M6 -12h12M6 -7h12M6 -2h8', 0.9) + `<circle cx="17" cy="2" r="2.4" fill="${PEACH}"/>` })] });
    },
  },
  {
    year: '1792', place: 'Wall Street, New York', title: 'A deal under a tree',
    body: 'Twenty-four brokers sign the Buttonwood Agreement, setting common rules for trading. It is the start of what became the New York Stock Exchange.',
    alt: 'Drawing: two brokers in three-cornered hats shake hands beneath a buttonwood tree.',
    draw: () => ground()
      + solid('M124 172q4 -40 1 -84l10 0q-3 44 3 84z', '#8a6a4a', 1.4) + ln('M130 104l-14 -14M131 96l16 -16', 1.6)
      + `<g class="act-sway" style="transform-box:fill-box;transform-origin:50% 100%">${print('M80 76q-8 -26 18 -32q4 -24 32 -20q22 -14 40 6q26 0 22 26q14 18 -8 30q-10 14 -34 8q-20 10 -40 -2q-26 4 -30 -16z', GREEN)}</g>`
      + person({ x: 92, coat: BLUE, hat: 'tricorn', arms: [[-14, -64, -10, -50], Object.assign([22, -72, 38, -70], { act: 'act-shake' })] })
      + person({ x: 168, f: -1, coat: PEACH, hat: 'tricorn', arms: [[-14, -64, -10, -50], Object.assign([22, -72, 38, -70], { act: 'act-shake' })] }),
  },
  {
    year: '1867', place: 'New York', title: 'Prices on paper tape',
    body: 'The stock ticker prints trades on a thin ribbon of paper, so offices far from the exchange floor can follow prices as they happen.',
    alt: 'Drawing: a clerk in a bowler hat reads a ribbon of paper tape running out of a glass-domed ticker machine.',
    draw: () => ln('M146 172l8 -48M190 172l-8 -48M150 150h36', 1.6) + solid('M138 124h60v-14h-60z', '#8a6a4a', 1.4)
      + solid('M148 110h40v-10h-40z', DARK, 1.3) + `<path d="M150 100q0 -26 18 -26t18 26" fill="rgba(255,255,255,.35)" stroke="${INK}" stroke-width="1.3"/>` + ln('M168 100v-12M162 92h12', 1.2)
      + `<path class="tape" d="M148 104C128 104 122 94 112 94C104 96 98 120 108 136C118 152 96 160 92 172" fill="none" stroke="${INK}" stroke-width="7.5" stroke-linecap="round"/><path class="tape" d="M148 104C128 104 122 94 112 94C104 96 98 120 108 136C118 152 96 160 92 172" fill="none" stroke="${PAPER}" stroke-width="5" stroke-linecap="round"/><path class="tape-ink" d="M148 104C128 104 122 94 112 94C104 96 98 120 108 136C118 152 96 160 92 172" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="2 3 5 4"/>`
      + ground() + person({ x: 72, coat: BLUE, hat: 'bowler', arms: [[16, -70, 38, -78], [24, -82, 40, -84]] }),
  },
  {
    year: '1950', place: 'New York', title: 'Pay later, with a card',
    body: 'Diners Club launches a charge card that works at many different restaurants, an early step toward the card in almost every wallet.',
    alt: 'Drawing: a diner at a small table hands a card to a waiter who carries a tray.',
    draw: () => ground() + ln('M64 172V96M64 132h28M90 132V172', 1.8)
      + ln('M104 122h70M114 122l-4 50M164 122l4 50', 1.8) + `<ellipse cx="128" cy="118" rx="12" ry="3.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>` + ln('M150 118v-12M147 106h6', 1.1)
      + person({ x: 80, sit: true, y: 172, coat: PEACH, hat: 'bun', arms: [[10, -58, 26, -50], Object.assign([24, -70, 50, -74], { act: 'act-offer', hold: solid('M0 -6h14v9h-14z', BLUE, 1.2) + ln('M2 -2h9', 0.9) })] })
      + person({ x: 212, f: -1, coat: PAPER, arms: [Object.assign([-20, -100, -8, -116], { hold: ln('M-18 0h26', 2.2) + `<path d="M-14 0q4 -9 10 -9t10 9" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>` }), [20, -70, 34, -78]] }),
  },
  {
    year: '1971', place: 'United States', title: 'Quotes on screens',
    body: 'Nasdaq starts showing stock quotes on computer terminals instead of a trading floor. That August, the US stops swapping dollars for gold with other countries.',
    alt: 'Drawing: a person at a desk types on a terminal with a glowing screen; a gold bar sits at the edge of the desk.',
    draw: () => ground() + ln('M104 124h126M114 124v48M222 124v48', 1.8)
      + solid('M140 72h58v48h-58z', '#cfc6b2', 1.5) + `<rect class="crt" x="146" y="78" width="46" height="34" rx="4" fill="${DARK}" stroke="${INK}" stroke-width="1.2"/>`
      + `<g class="crt-rows" stroke="#ffb38f" stroke-width="2" stroke-linecap="round">${[84, 92, 100, 108].map((y, i) => `<path d="M151 ${y}h${10 + (i * 7) % 13}M${170 - (i % 2) * 4} ${y}h${12 - i}"/>`).join('')}</g>`
      + solid('M136 120h38l-3 4h-32z', '#9a9a92', 1.1) + solid('M200 122l4 -10h18l4 10z', GOLD, 1.3)
      + ln('M60 172V104M60 134h26M86 134V172', 1.8)
      + person({ x: 74, sit: true, coat: BLUE, hat: 'cap', arms: [[18, -56, 66, -50], Object.assign([22, -62, 72, -52], { act: 'act-type' })] }),
  },
  {
    year: '2015', place: 'Chicago', title: 'The pits go quiet',
    body: 'Traders once shouted and used hand signals on crowded floors. As orders moved to screens and code, Chicago closed most of its futures pits.',
    alt: 'Drawing: a trader in a bright jacket signals with a raised hand while another shouts behind; screens line the wall above.',
    draw: () => [26, 82, 138, 194].map((x) => solid(`M${x} 18h44v26h-44z`, DARK, 1.2) + ln(`M${x + 6} 34l8 -6l8 4l8 -9l8 3`, 1.4, ` stroke="${PEACH}"`)).join('')
      + ln('M10 172q120 -26 240 0M24 160q106 -22 212 0', 1.1)
      + person({ x: 186, f: -1, s: 0.78, y: 160, coat: BLUE, arms: [Object.assign([-18, -110, -12, -128], { act: 'act-wave' }), Object.assign([18, -112, 16, -130], { act: 'act-wave2' })] })
      + person({ x: 102, coat: PEACH, under: solid('M3 -78h8v10h-8z', PAPER, 1), arms: [[16, -64, 28, -70], Object.assign([24, -110, 30, -130], { act: 'act-signal', hold: ln('M-2 -4v-6M1 -5v-7M4 -4v-6', 1.6) })] }),
  },
  {
    year: '2009', place: 'Online', title: 'Money on a shared ledger',
    body: 'Bitcoin starts running: a currency where a public chain of records, not a bank, keeps track of who owns what.',
    alt: 'Drawing: a person in a hoodie works at a laptop while a chain of linked blocks rises out of the screen.',
    draw: () => ground() + ln('M96 124h70M104 124v48M158 124v48M48 172V104M48 134h26M74 134V172', 1.8)
      + solid('M118 122l6 -30h34l-4 30z', '#cfc6b2', 1.3) + ln('M108 122h52', 2.2)
      + `<g class="blocks">${[[166, 86], [190, 66], [214, 46], [236, 28]].map(([x, y], i) => (i ? ln(`M${x - 13} ${y + 13}L${x - 5} ${y + 5}`, 1.4) : '') + `<rect class="blk" x="${x - 9}" y="${y - 9}" width="18" height="18" fill="${i === 3 ? PEACH : PAPER}" stroke="${INK}" stroke-width="1.4" transform="rotate(${(i % 2 ? 6 : -5)} ${x} ${y})"/>`).join('')}</g>`
      + person({ x: 62, sit: true, coat: DARK, hat: 'hood', arms: [[18, -56, 52, -50], Object.assign([22, -62, 58, -52], { act: 'act-type' })] }),
  },
  {
    year: '2016', place: 'India', title: 'Pay by scanning a code',
    body: 'UPI lets people send money from phone to phone in seconds, from big shops to street stalls, often by scanning a QR code.',
    alt: 'Drawing: a shopper holds a phone up to a QR code at a vegetable stall while the seller looks on.',
    draw: () => {
      const r = rng(7); let qr = '';
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const corner = (i < 2 && j < 2) || (i < 2 && j > 4) || (i > 4 && j < 2); if (corner || r() > 0.55) qr += `<rect x="${155 + i * 3}" y="${86 + j * 3}" width="3" height="3" fill="${INK}"/>`; }
      const stripes = Array.from({ length: 7 }, (_, i) => `<path d="M${140 + i * 15} 34h15v14q-7.5 5 -15 0z" fill="${i % 2 ? PAPER : PEACH}" stroke="${INK}" stroke-width="1.2"/>`).join('');
      return ground() + ln('M144 48V172M242 48V172', 2)
        + person({ x: 212, f: -1, coat: GREEN, hat: 'bun', arms: [[-12, -64, -6, -52], [18, -70, 28, -66]] })
        + stripes + solid('M136 120h112v52h-112z', '#c79a6a', 1.4) + ln('M136 132h112', 1)
        + [[200, 114, GREEN], [212, 114, PEACH], [224, 115, GREEN], [206, 106, PEACH], [218, 106, GREEN]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="6" fill="${c}" stroke="${INK}" stroke-width="1.1"/>`).join('')
        + solid('M150 81h31v31h-31z', PAPER, 1.3) + qr + ln('M165.5 112v8', 1.6)
        + `<g class="ping"><circle cx="165.5" cy="96.5" r="20" fill="none" stroke="${BLUE}" stroke-width="2"/></g>`
        + person({ x: 92, coat: BLUE, arms: [[14, -64, 20, -52], Object.assign([24, -84, 46, -88], { act: 'act-offer', hold: solid('M0 -12h9v16h-9z', DARK, 1.2) + `<rect x="1.6" y="-10" width="5.8" height="11" fill="#9FD7FF"/>` })] });
    },
  },
  {
    year: 'Today', place: 'Anywhere', title: 'A thousand backtests before lunch',
    body: 'Software lets anyone try thousands of strategy versions in an afternoon. Try enough and one will look brilliant by luck. Compass checks which results are real.',
    alt: 'Drawing: a person at a laptop watches dozens of lines fan out from the screen; one bright line shoots up, then flattens.',
    link: true,
    draw: () => {
      const r = rng(11); let fan = '';
      for (let k = 0; k < 14; k++) { let y = 96, d = 'M128 96'; for (let i = 1; i <= 10; i++) { y += (r() - 0.5) * 16; d += `L${128 + i * 11} ${f1(y)}`; } fan += `<path d="${d}" fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="1"/>`; }
      fan += `<path class="lucky" d="M128 96L139 88L150 80L161 70L172 60L183 50L194 52L205 56L216 54L227 58L238 55" fill="none" stroke="${PEACH}" stroke-width="2.6" stroke-linecap="round"/>`;
      return ground() + `<g class="fan">${fan}</g>` + ln('M92 124h58M100 124v48M144 124v48M40 172V104M40 134h26M66 134V172', 1.8)
        + solid('M104 122l6 -30h30l-4 30z', '#cfc6b2', 1.3) + ln('M96 122h48', 2.2)
        + person({ x: 54, sit: true, coat: PEACH, arms: [[18, -56, 44, -50], Object.assign([22, -62, 50, -52], { act: 'act-type' })] });
    },
  },
];

const markup = () => ERAS.map((e, i) => `<article class="plate" style="--r:${[-0.8, 0.6, -0.4, 0.9, -0.7, 0.4, -0.9, 0.7, -0.5, 0.8, -0.3][i]}deg">
  <svg viewBox="0 12 260 172" role="img" aria-label="${e.alt}"><g filter="url(#inkWobble)">${e.draw()}</g></svg>
  <p class="plate-y">${e.year}</p><p class="plate-p">${e.place}</p><h3>${e.title}</h3><p class="plate-b">${e.body}</p>${e.link ? '<a class="plate-link" href="#filmSec">See the problem <span aria-hidden="true">↓</span></a>' : ''}
</article>`).join('');

/** Mount the strip. `calm()` is the shared reduced-motion test. */
export function mountEras(calm) {
  const sec = document.getElementById('eras'), track = document.getElementById('erasTrack');
  if (!sec || !track) return;
  track.insertAdjacentHTML('beforeend', markup());
  const bar = document.getElementById('erasBar'), stick = sec.querySelector('.mx-eras-stick');
  const fine = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const wide = () => window.innerWidth >= 900 && window.innerHeight >= 560 && !calm();
  let travel = 0, pinned = false;

  const layout = () => {
    pinned = wide();
    sec.classList.toggle('pin', pinned);
    track.style.transform = '';
    // The strip moves 1.4 px for every pixel scrolled, so the pinned stretch is shorter than the strip is wide.
    if (pinned) { travel = Math.max(0, track.scrollWidth - window.innerWidth); sec.style.height = `${Math.round(travel / (0.94 * 1.4)) + window.innerHeight}px`; }
    else { travel = 0; sec.style.height = ''; }
    track.tabIndex = pinned ? -1 : 0;
    move();
  };
  const progress = () => {
    // Hold still for the first few percent so the title can be read before the strip starts moving.
    if (pinned) { const r = sec.getBoundingClientRect(), raw = -r.top / Math.max(1, r.height - window.innerHeight); return Math.max(0, Math.min(1, (raw - 0.06) / 0.94)); }
    const m = track.scrollWidth - track.clientWidth; return m > 0 ? track.scrollLeft / m : 0;
  };
  const move = () => {
    const p = progress();
    if (pinned) track.style.transform = `translate3d(${f1(-p * travel)}px,0,0)`;
    if (bar) bar.style.setProperty('--p', p.toFixed(4));
  };
  let raf = 0; const kick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; move(); }); };
  window.addEventListener('scroll', kick, { passive: true });
  track.addEventListener('scroll', kick, { passive: true });
  let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  document.addEventListener('compass:settings', layout);
  layout();

  // Drag the strip with a mouse: in the pinned mode the page scrolls, otherwise the strip does.
  let drag = null;
  stick.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('a, button')) return;
    drag = { x: e.clientX, moved: false }; sec.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x; drag.x = e.clientX; if (Math.abs(dx) > 0) drag.moved = true;
    if (pinned) window.scrollBy(0, -dx * 1.4); else track.scrollLeft -= dx * 1.4;
  });
  const end = () => { if (drag) { drag = null; sec.classList.remove('dragging'); } };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  stick.addEventListener('dragstart', (e) => e.preventDefault());

  // Each plate's drawing is sketched in the first time it comes into view: ink lines in drawing order, each colour
  // printing in just after its outline, the plate settling onto the page, then the scene acts out its moment once.
  // The paper and the words are there from the start; only the drawing waits.
  if (!calm() && 'IntersectionObserver' in window) {
    const stroked = (el) => { const s = el.getAttribute('stroke'); return !!s && s !== 'none'; };
    const filled = (el) => { const f = el.getAttribute('fill'); return !!f && f !== 'none'; };
    sec.querySelectorAll('.plate svg').forEach((svg) => {
      let i = 0;
      svg.querySelectorAll('path, circle, rect, ellipse').forEach((el) => {
        if (el.closest('.lucky, .tape-ink, .ping') || el.hasAttribute('stroke-dasharray')) return; // these have their own dash motion
        const k = Math.min(i, 40);
        if (stroked(el)) { el.setAttribute('pathLength', '1'); el.classList.add('sk'); i++; }
        if (filled(el)) el.classList.add(stroked(el) ? 'sf' : /^translate/.test(el.getAttribute('transform') || '') ? 'pf' : 'ff');
        el.style.setProperty('--i', k);
      });
    });
    // Hide the drawings at once (no transition), so only the drawing-in is animated.
    sec.classList.add('sketch', 'prep'); void sec.offsetWidth; sec.classList.remove('prep');
    const SK = ['sk', 'sf', 'pf', 'ff'];
    const settle = (pl) => pl.querySelectorAll('.sk, .sf, .pf, .ff').forEach((el) => { el.classList.remove(...SK); el.style.removeProperty('--i'); el.removeAttribute('pathLength'); });
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const pl = e.target; io.unobserve(pl); pl.classList.add('inked');
      setTimeout(() => { settle(pl); if (!calm()) { pl.classList.add('play'); setTimeout(() => pl.classList.remove('play'), 2600); } }, 2200);
    }), { threshold: 0.35 });
    sec.querySelectorAll('.plate').forEach((pl) => io.observe(pl));
  }

  // With a mouse, a plate is picked up: it straightens and lifts, leans toward the pointer, and its hard shadow drops
  // away; pressing pushes it back down onto the page. It moves on a spring in real time, so it takes as long on any
  // screen, and it settles back to its resting angle when the pointer leaves.
  if (fine) sec.querySelectorAll('.plate').forEach((pl) => {
    const r0 = parseFloat(pl.style.getPropertyValue('--r')) || 0;
    const rest = { x: 0.5, y: 0.5, h: 0, p: 0 }, cur = { ...rest }, to = { ...rest }, vel = { x: 0, y: 0, h: 0, p: 0 };
    let raf = 0, last = 0;
    // The cards' spring (ui/spring.js): the lean follows without overshoot, the lift and the press give a little.
    const feel = { x: { w: 20, z: 0.85 }, y: { w: 20, z: 0.85 }, h: { w: 18, z: 0.62 }, p: { w: 22, z: 0.6 } };
    const frame = (now) => {
      raf = 0;
      const moving = spring(cur, vel, to, frameDt(now, last), feel);
      last = moving ? now : 0;
      const { x, y, h, p } = cur;
      if (!moving && !h && !p) { pl.style.transform = ''; pl.style.boxShadow = ''; pl.classList.remove('held'); return; }
      pl.style.transform = `perspective(900px) translateY(${f1(-7 * h + 6 * p)}px) rotate(${(r0 * (1 - h)).toFixed(2)}deg) rotateX(${((0.5 - y) * 5 * h).toFixed(2)}deg) rotateY(${((x - 0.5) * 7 * h).toFixed(2)}deg)`;
      pl.style.boxShadow = `${f1(5 + 4 * h - 7 * p - (x - 0.5) * 4 * h)}px ${f1(6 + 6 * h - 9 * p - (y - 0.5) * 3 * h)}px 0 var(--inkc)`;
      if (moving) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    pl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || calm()) return;
      const r = pl.getBoundingClientRect();
      to.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); to.y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); to.h = 1;
      if (!pl.classList.contains('held')) { cur.x = to.x; cur.y = to.y; pl.classList.add('held'); }
      go();
    });
    pl.addEventListener('pointerleave', () => { Object.assign(to, rest); go(); });
    pl.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !calm()) { to.p = 1; go(); } });
    window.addEventListener('pointerup', () => { if (to.p) { to.p = 0; go(); } });
  });

  // Heads turn toward the pointer; eyes go a little further. Only while the strip is on screen.
  if (!fine) return;
  const heads = [...sec.querySelectorAll('.hd')].map((h) => ({ h, e: h.querySelector('.ey'), c: h.querySelector('circle') }));
  let pt = null, on = false, hraf = 0;
  // Each head turns about its own centre.
  heads.forEach((o) => { o.cy = Number(o.c.getAttribute('cy')); });
  const look = () => {
    hraf = 0;
    const still = calm() || !pt;
    for (const o of heads) {
      if (still) { o.h.removeAttribute('transform'); o.e.removeAttribute('transform'); continue; }
      const r = o.c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = pt.x - cx, dy = pt.y - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260);
      const ux = (dx / d) * k, uy = (dy / d) * k;
      o.h.setAttribute('transform', `translate(${f1(ux * 1.6)} ${f1(uy * 1.4)}) rotate(${f1(ux * 8)} 0 ${o.cy})`);
      o.e.setAttribute('transform', `translate(${f1(ux * 1.8)} ${f1(uy * 1.6)})`);
    }
  };
  const want = () => { if (on && !hraf) hraf = requestAnimationFrame(look); };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; want(); }).observe(sec);
  window.addEventListener('pointermove', (e) => { pt = { x: e.clientX, y: e.clientY }; want(); }, { passive: true });
  window.addEventListener('scroll', want, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pt = null; want(); });
}
