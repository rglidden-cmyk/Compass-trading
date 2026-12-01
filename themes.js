// Chart theme colours and options for light and dark. Pure: no DOM, safe to import in Node.

export const THEMES = {
  dark: { text: '#8a8a93', grid: '#17171a', line: '#26262b', cross: '#55555d', label: '#26262b', up: '#26a69a', down: '#ef5350', accent: '#ff9f1a', blue: '#6aa8ff', warn: '#e0a43a' },
  light: { text: '#6b6b70', grid: '#efefec', line: '#dcdcd8', cross: '#a0a0a6', label: '#3a3a3f', up: '#089981', down: '#e5484d', accent: '#d97706', blue: '#1f6feb', warn: '#865a00' },
};

/** Chart options layered over a chart's own, so colours follow the theme. */
export function chartOptions(t = THEMES.dark) {
  return {
    layout: { background: { color: 'transparent' }, textColor: t.text, fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 11 },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    rightPriceScale: { borderColor: t.line },
    timeScale: { borderColor: t.line },
    crosshair: { vertLine: { color: t.cross, labelBackgroundColor: t.label }, horzLine: { color: t.cross, labelBackgroundColor: t.label } },
  };
}

/** Read a price out of formatted text ("$1,234.50"), or null. Used for tick flashes. */
export const parsePx = (s) => { const n = Number(String(s).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) && /\d/.test(s) ? n : null; };
