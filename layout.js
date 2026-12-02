// Terminal workspace engine (directive v3 §13.3). Pure: no DOM. Decides how many panels a workspace has, where they
// sit, how big they are, and validates saved workspaces. The terminal (ui/views.js) renders whatever this returns.
//
// A workspace = { layout, slots, spans }: `layout` names a column count (and a preset), `slots` lists panel codes in
// reading order (1–9), `spans` gives each slot a width and height in grid cells (1 or 2).

export const MAX_PANELS = 9;
export const PRESETS = {
  '3x2': { name: '3 × 2 (six panels)', cols: 3, count: 6 },
  '2x2': { name: '2 × 2 (four panels)', cols: 2, count: 4 },
  '4x2': { name: '4 × 2 (eight panels)', cols: 4, count: 8 },
  '2x3': { name: '2 × 3 (tall, six panels)', cols: 2, count: 6 },
  'focus3': { name: '1 large + 2 (three panels)', cols: 2, count: 3, spans: [{ w: 1, h: 2 }] },
  'wide5': { name: '1 wide + 4 (five panels)', cols: 4, count: 5, spans: [{ w: 4, h: 1 }] },
  '1x1': { name: 'Single panel', cols: 1, count: 1 },
};
export const ROW_HEIGHTS = { compact: '30vh', normal: '42vh', tall: '60vh' };
const FILL = ['GP', 'W', 'DES', 'N', 'FA', 'ASK', 'TOP', 'MOST', 'WEI'];
const one = () => ({ w: 1, h: 1 });

/** Columns for a layout name (unknown names fall back to 3). */
export const colsOf = (layout) => PRESETS[layout]?.cols ?? 3;

/** Clamp a span to the grid: width ≤ columns, both 1–4. */
export function clampSpan(s, cols) {
  const w = Math.max(1, Math.min(cols, Math.round(Number(s?.w) || 1)));
  const h = Math.max(1, Math.min(2, Math.round(Number(s?.h) || 1)));
  return { w, h };
}

/** Normalise a workspace against the known panel codes: valid codes only, 1–9 slots, spans that fit. */
export function normalize(ws, codes) {
  const valid = (c) => typeof c === 'string' && Object.hasOwn(codes, c);
  const layout = Object.hasOwn(PRESETS, ws?.layout) ? ws.layout : '3x2';
  const cols = colsOf(layout);
  let slots = (Array.isArray(ws?.slots) ? ws.slots : []).filter(valid).slice(0, MAX_PANELS);
  if (!slots.length) slots = FILL.filter(valid).slice(0, PRESETS[layout].count);
  const spans = slots.map((_, i) => clampSpan(ws?.spans?.[i] ?? one(), cols));
  return { layout, slots, spans };
}

/** Apply a preset: keep existing panels in order, fill or trim to its count, and use its spans. */
export function applyPreset(ws, layout, codes) {
  const p = PRESETS[layout];
  if (!p) throw new Error(`Unknown layout: ${layout}`);
  const slots = [...ws.slots];
  for (const c of FILL) { if (slots.length >= p.count) break; if (Object.hasOwn(codes, c) && !slots.includes(c)) slots.push(c); }
  while (slots.length < p.count) slots.push('W');
  const trimmed = slots.slice(0, p.count);
  return normalize({ layout, slots: trimmed, spans: trimmed.map((_, i) => p.spans?.[i] ?? one()) }, codes);
}

export function swap(ws, i, j) {
  if (i === j || i < 0 || j < 0 || i >= ws.slots.length || j >= ws.slots.length) return ws;
  const slots = [...ws.slots], spans = [...ws.spans];
  [slots[i], slots[j]] = [slots[j], slots[i]];
  [spans[i], spans[j]] = [spans[j], spans[i]];
  return { ...ws, slots, spans };
}

export function setPanel(ws, i, code, codes) {
  if (!Object.hasOwn(codes, code)) throw new Error(`Unknown function: ${code}`);
  const slots = [...ws.slots]; slots[i] = code;
  return { ...ws, slots };
}

export function addPanel(ws, code, codes) {
  if (ws.slots.length >= MAX_PANELS) throw new Error(`A workspace holds at most ${MAX_PANELS} panels.`);
  if (!Object.hasOwn(codes, code)) throw new Error(`Unknown function: ${code}`);
  return { ...ws, slots: [...ws.slots, code], spans: [...ws.spans, one()] };
}

export function removePanel(ws, i) {
  if (ws.slots.length <= 1) throw new Error('A workspace needs at least one panel.');
  return { ...ws, slots: ws.slots.filter((_, k) => k !== i), spans: ws.spans.filter((_, k) => k !== i) };
}

/** Toggle a slot between normal size and wider (w) or taller (h). */
export function toggleSpan(ws, i, dim) {
  const cols = colsOf(ws.layout);
  const spans = ws.spans.map((s, k) => {
    if (k !== i) return s;
    if (dim === 'w') return clampSpan({ ...s, w: s.w >= Math.min(2, cols) ? 1 : 2 }, cols);
    return clampSpan({ ...s, h: s.h === 2 ? 1 : 2 }, cols);
  });
  return { ...ws, spans };
}

/** CSS grid placement for each slot (spans as `span n`). */
export function gridCss(ws, rowHeight = 'normal') {
  return {
    columns: `repeat(${colsOf(ws.layout)}, minmax(0, 1fr))`,
    autoRows: `minmax(280px, ${ROW_HEIGHTS[rowHeight] || ROW_HEIGHTS.normal})`,
    // Dense packing fills holes left by wide or tall panels instead of leaving gaps.
    flow: 'row dense',
    cells: ws.spans.map((s) => ({ column: `span ${s.w}`, row: `span ${s.h}` })),
  };
}

/** Saved (user) workspaces: names 1–40 chars, at most 20, newest first; same name replaces. */
export function saveWorkspace(list, name, ws, codes, now = Date.now()) {
  const n = String(name ?? '').trim().slice(0, 40);
  if (!n) throw new Error('Give the workspace a name.');
  const clean = normalize(ws, codes);
  const rest = (list || []).filter((w) => w.name.toLowerCase() !== n.toLowerCase());
  if (rest.length >= 20) throw new Error('You can keep at most 20 saved workspaces. Delete one first.');
  return [{ id: `u-${now.toString(36)}`, name: n, savedAt: now, ...clean }, ...rest];
}

export const deleteWorkspace = (list, id) => (list || []).filter((w) => w.id !== id);
