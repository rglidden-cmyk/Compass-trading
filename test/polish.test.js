import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, chartOptions, recolor, parsePx } from '../polish.js';

test('chart colours follow the theme and old app colours are remapped', () => {
  const o = chartOptions(THEMES.light);
  assert.equal(o.layout.textColor, THEMES.light.text);
  assert.equal(o.grid.vertLines.color, THEMES.light.grid);
  assert.equal(recolor('#2ea043', THEMES.dark), THEMES.dark.up);
  assert.equal(recolor('rgba(248,81,73,.35)', THEMES.dark), THEMES.dark.down + '59');
  assert.equal(recolor('#4ea1ff', THEMES.dark), '#4ea1ff');
});

test('price parsing for tick flashes', () => {
  assert.equal(parsePx('$1,234.50'), 1234.5);
  assert.equal(parsePx('—'), null);
});
