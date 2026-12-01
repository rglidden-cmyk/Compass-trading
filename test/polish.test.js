import test from 'node:test';
import { formatPrice, formatVolume } from '../themes.js';

test('chart price and volume text: separators, sensible decimals, true minus', () => {
  const a = (x, y) => { if (x !== y) throw new Error(`${x} !== ${y}`); };
  a(formatPrice(300000), '300,000');
  a(formatPrice(1234.5), '1,234.50');
  a(formatPrice(0.12345), '0.1235');
  a(formatPrice(-12.5), '−12.50');
  a(formatPrice(null), '—');
  a(formatVolume(431800), '431.8K');
  a(formatVolume(3370000), '3.37M');
  a(formatVolume(1.2e9), '1.20B');
});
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
