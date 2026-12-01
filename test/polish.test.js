import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, chartOptions, parsePx } from '../themes.js';

test('chart colours follow the theme in both modes', () => {
  const o = chartOptions(THEMES.light);
  assert.equal(o.layout.textColor, THEMES.light.text);
  assert.equal(o.grid.vertLines.color, THEMES.light.grid);
  assert.equal(chartOptions(THEMES.dark).layout.textColor, THEMES.dark.text);
  assert.notEqual(THEMES.dark.up, THEMES.dark.down);
});

test('price parsing for tick flashes', () => {
  assert.equal(parsePx('$1,234.50'), 1234.5);
  assert.equal(parsePx('—'), null);
});
