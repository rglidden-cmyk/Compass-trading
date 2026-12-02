import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, applyPreset, swap, setPanel, addPanel, removePanel, toggleSpan, gridCss, saveWorkspace, deleteWorkspace, PRESETS, MAX_PANELS } from '../layout.js';
import { CODES } from '../core.js';

test('normalize drops unknown codes, caps at 9 panels and clamps spans to the grid', () => {
  const ws = normalize({ layout: '2x2', slots: ['GP', 'NOPE', 'W', ...Array(12).fill('N')], spans: [{ w: 9, h: 9 }] }, CODES);
  assert.equal(ws.slots.length, MAX_PANELS);
  assert.ok(!ws.slots.includes('NOPE'));
  assert.deepEqual(ws.spans[0], { w: 2, h: 2 });
  assert.equal(normalize({ layout: 'weird' }, CODES).layout, '3x2');
  assert.equal(normalize({ layout: 'weird' }, CODES).slots.length, 6);
});

test('presets keep panels in order and fill or trim to their count', () => {
  const base = normalize({ layout: '3x2', slots: ['DES', 'GP', 'FA', 'N', 'ASK', 'W'] }, CODES);
  const f = applyPreset(base, 'focus3', CODES);
  assert.deepEqual(f.slots, ['DES', 'GP', 'FA']);
  assert.deepEqual(f.spans[0], { w: 1, h: 2 });
  const e = applyPreset(base, '4x2', CODES);
  assert.equal(e.slots.length, 8);
  assert.deepEqual(e.slots.slice(0, 6), base.slots);
  assert.equal(new Set(e.slots).size, 8, 'fills with panels not already open');
  assert.deepEqual(applyPreset(base, 'wide5', CODES).spans[0], { w: 4, h: 1 });
  assert.throws(() => applyPreset(base, 'nope', CODES), /Unknown layout/);
  for (const k of Object.keys(PRESETS)) assert.equal(applyPreset(base, k, CODES).slots.length, PRESETS[k].count);
});

test('swap, set, add, remove and resize panels', () => {
  let ws = normalize({ layout: '3x2', slots: ['DES', 'GP', 'FA'] }, CODES);
  ws = toggleSpan(ws, 1, 'w');
  ws = swap(ws, 0, 1);
  assert.deepEqual(ws.slots, ['GP', 'DES', 'FA']);
  assert.deepEqual(ws.spans[0], { w: 2, h: 1 }, 'span travels with its panel');
  assert.equal(swap(ws, 0, 7), ws);
  ws = setPanel(ws, 2, 'REL', CODES);
  assert.equal(ws.slots[2], 'REL');
  assert.throws(() => setPanel(ws, 2, 'XXX', CODES), /Unknown function/);
  ws = addPanel(ws, 'EXP', CODES);
  assert.equal(ws.slots.length, 4);
  ws = removePanel(ws, 0);
  assert.deepEqual(ws.slots, ['DES', 'REL', 'EXP']);
  assert.throws(() => removePanel(normalize({ layout: '1x1', slots: ['GP'] }, CODES), 0), /at least one/);
  let full = normalize({ layout: '3x2', slots: Array(9).fill('W') }, CODES);
  assert.throws(() => addPanel(full, 'GP', CODES), /at most 9/);
  ws = toggleSpan(ws, 0, 'h'); assert.equal(ws.spans[0].h, 2);
  ws = toggleSpan(ws, 0, 'h'); assert.equal(ws.spans[0].h, 1);
  const one = toggleSpan(normalize({ layout: '1x1', slots: ['GP'] }, CODES), 0, 'w');
  assert.equal(one.spans[0].w, 1, 'cannot be wider than the grid');
});

test('grid CSS and saved workspaces', () => {
  const ws = normalize({ layout: 'focus3', slots: ['GP', 'W', 'N'], spans: [{ w: 1, h: 2 }] }, CODES);
  const css = gridCss(ws, 'tall');
  assert.equal(css.columns, 'repeat(2, minmax(0, 1fr))');
  assert.match(css.autoRows, /60vh/);
  assert.deepEqual(css.cells[0], { column: 'span 1', row: 'span 2' });
  let list = saveWorkspace([], '  My desk ', ws, CODES, 1);
  assert.equal(list[0].name, 'My desk');
  list = saveWorkspace(list, 'my DESK', { ...ws, slots: ['FA'] }, CODES, 2);
  assert.equal(list.length, 1, 'same name replaces');
  assert.deepEqual(list[0].slots, ['FA']);
  assert.throws(() => saveWorkspace(list, '  ', ws, CODES), /name/);
  assert.equal(deleteWorkspace(list, list[0].id).length, 0);
});
