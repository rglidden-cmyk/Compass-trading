// Compass chart engine: a dependency-free canvas chart for daily bars.
// Candles / OHLC / line / area; linear, log and percent scales; volume; overlays; any number of indicator panes that
// share one time axis and one synchronized crosshair; wheel and pinch zoom, drag to pan, Shift+drag to select a range,
// keyboard control, fullscreen and PNG snapshots. Draws only the visible bars, at most once per animation frame.
const DPR = () => Math.min(2, window.devicePixelRatio || 1);
const css = (n, f) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || f;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fin = (v) => v != null && Number.isFinite(v);

function niceTicks(lo, hi, count = 5) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export class Chart {
  constructor(host, { ariaLabel = 'Price chart', onHover = null } = {}) {
    this.host = host; this.onHover = onHover;
    host.classList.add('chart-host');
    host.tabIndex = 0; host.setAttribute('role', 'img'); host.setAttribute('aria-label', `${ariaLabel}. Arrow keys pan, plus and minus zoom, Home and End jump.`);
    this.canvas = document.createElement('canvas'); host.append(this.canvas);
    this.legend = document.createElement('div'); this.legend.className = 'chart-legend'; this.legend.setAttribute('aria-hidden', 'true'); host.append(this.legend);
    this.ctx = this.canvas.getContext('2d');
    this.bars = []; this.opt = { type: 'candles', scale: 'lin', volume: true, overlays: [], panes: [], compare: null, mainHeight: 400 };
    this.i0 = 0; this.i1 = 0; this.hover = null; this.sel = null; this.raf = 0; this.simulated = false;
    this.pointers = new Map();
    this._wire();
    if ('ResizeObserver' in window) new ResizeObserver(() => this.draw()).observe(host);
  }

  setData(bars, { symbol = '', simulated = false } = {}) {
    this.bars = bars || []; this.symbol = symbol; this.simulated = simulated;
    this.close = this.bars.map((b) => b.c);
    this.setRange(Math.max(0, this.bars.length - 252), this.bars.length - 1);
  }
  setOptions(o) { Object.assign(this.opt, o); this._layout(); this.draw(); }
  setRange(a, b) { const n = this.bars.length; if (!n) return; this.i1 = Math.min(n - 1, Math.max(b, 5)); this.i0 = Math.max(0, Math.min(a, this.i1 - 5)); this.draw(); }
  /** Preset ranges: 1M 3M 6M YTD 1Y 3Y 5Y MAX. */
  range(key) {
    const n = this.bars.length; if (!n) return;
    const days = { '1M': 21, '3M': 63, '6M': 126, '1Y': 252, '3Y': 756, '5Y': 1260 }[key];
    if (key === 'MAX') return this.setRange(0, n - 1);
    if (key === 'YTD') { const y = String(this.bars[n - 1].t).slice(0, 4); const k = this.bars.findIndex((b) => String(b.t).slice(0, 4) === y); return this.setRange(Math.max(0, k - 1), n - 1); }
    this.setRange(n - 1 - days, n - 1);
  }
  snapshot(name = 'compass-chart.png') {
    this._render(true);
    this.canvas.toBlob((blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); this.draw(); });
  }
  draw() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this._render()); }

  _layout() {
    const paneH = this.opt.panes.reduce((a, p) => a + (p.height || 110), 0);
    this.host.style.height = `${(this.opt.mainHeight || 400) + paneH + 24}px`;
  }

  // ---------- geometry ----------
  _geom() {
    const w = this.host.clientWidth || 800, h = this.host.clientHeight || 500;
    const axisW = 66, axisH = 24, L = 0, R = w - axisW;
    const panes = [{ id: 'main', y: 0, h: h - axisH - this.opt.panes.reduce((a, p) => a + (p.height || 110), 0) }];
    let y = panes[0].h; for (const p of this.opt.panes) { panes.push({ id: p.id, y, h: p.height || 110, spec: p }); y += p.height || 110; }
    const n = this.i1 - this.i0 + 1, bw = (R - L) / n;
    return { w, h, L, R, axisW, axisH, panes, n, bw, X: (i) => L + (i - this.i0 + 0.5) * bw, I: (x) => Math.round(this.i0 + (x - L) / bw - 0.5) };
  }

  _mainScale(g) {
    const { i0, i1 } = this, B = this.bars, sc = this.opt.scale;
    const base = B[i0]?.c;
    const tf = (v) => (sc === 'log' ? Math.log(v) : sc === 'pct' ? v / base - 1 : v);
    let lo = Infinity, hi = -Infinity;
    const take = (v) => { if (fin(v) && (sc !== 'log' || v > 0)) { const t = tf(v); if (t < lo) lo = t; if (t > hi) hi = t; } };
    for (let i = i0; i <= i1; i++) { const b = B[i]; if (!b) continue; if (this.opt.type === 'candles' || this.opt.type === 'ohlc') { take(b.h); take(b.l); } else take(b.c); }
    for (const o of this.opt.overlays) { if (o.hidden) continue; for (const arr of [o.values, o.band?.up, o.band?.lo]) if (arr) for (let i = i0; i <= i1; i++) take(arr[i]); }
    if (this.opt.compare) for (let i = i0; i <= i1; i++) take(this._cmp(i));
    if (!(hi > lo)) { hi = lo + 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const p = g.panes[0], top = p.y + 18, bot = p.y + p.h * (this.opt.volume ? 0.8 : 1) - 8;
    return { tf, inv: (t) => (sc === 'log' ? Math.exp(t) : sc === 'pct' ? (t + 1) * base : t), lo, hi, Y: (v) => (fin(v) ? bot - ((tf(v) - lo) / (hi - lo)) * (bot - top) : null), Yt: (t) => bot - ((t - lo) / (hi - lo)) * (bot - top), T: (y) => lo + ((bot - y) / (bot - top)) * (hi - lo), top, bot, base };
  }
  _cmp(i) { const c = this.opt.compare; if (!c) return null; const v = c.values[i], b0 = c.values[this.i0]; const m = this.bars[this.i0]?.c; return fin(v) && fin(b0) && fin(m) ? (v / b0) * m : null; }

  _paneScale(p) {
    const s = p.spec, lo0 = s.range?.[0], hi0 = s.range?.[1];
    if (s.type === 'regime') return { lo: 0, hi: 1, top: p.y, bot: p.y + p.h, Y: () => p.y, T: () => 0 };
    let lo = Infinity, hi = -Infinity;
    if (s.range) { lo = lo0; hi = hi0; } else {
      for (const ser of s.series) for (let i = this.i0; i <= this.i1; i++) { const v = ser.values[i]; if (fin(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (s.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
      if (!(hi > lo)) { lo = (fin(lo) ? lo : 0) - 1; hi = lo + 2; }
      const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    }
    const top = p.y + 16, bot = p.y + p.h - 4;
    return { lo, hi, top, bot, Y: (v) => bot - ((v - lo) / (hi - lo)) * (bot - top), T: (y) => lo + ((bot - y) / (bot - top)) * (hi - lo) };
  }

  // ---------- rendering ----------
  _render(forExport = false) {
    const B = this.bars, cv = this.canvas, dpr = DPR();
    const g = this._geom(); const { w, h, L, R, panes, bw, X } = g;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = `${h}px`; }
    const c = this.ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const C = { bg: css('--surface', '#0E1117'), grid: css('--grid', '#1A2029'), line: css('--line', '#252D39'), text: css('--text', '#F1F4F8'), muted: css('--muted', '#95A0B1'), pos: css('--pos', '#20C997'), neg: css('--neg', '#F06464'), blue: css('--blue', '#4D8DFF'), warn: css('--warn', '#E8B45B') };
    c.fillStyle = C.bg; c.fillRect(0, 0, w, h);
    if (!B.length) { c.fillStyle = C.muted; c.font = '13px "Plus Jakarta Sans", sans-serif'; c.textAlign = 'center'; c.fillText('No data', w / 2, h / 2); return; }
    const mono = '10px "IBM Plex Mono", monospace';
    const ms = this._mainScale(g);

    // grid + time axis
    c.strokeStyle = C.grid; c.lineWidth = 1; c.font = mono; c.fillStyle = C.muted; c.textAlign = 'center';
    const span = this.i1 - this.i0, step = span > 1500 ? 'year' : span > 400 ? 'quarter' : span > 120 ? 'month' : 'week';
    let lastKey = null;
    for (let i = this.i0; i <= this.i1; i++) {
      const d = String(B[i].t).slice(0, 10), y = +d.slice(0, 4), m = +d.slice(5, 7) - 1, day = +d.slice(8, 10);
      const key = step === 'year' ? y : step === 'quarter' ? `${y}-${Math.floor(m / 3)}` : step === 'month' ? `${y}-${m}` : `${y}-${m}-${Math.floor((day - 1) / 7)}`;
      if (key !== lastKey && lastKey !== null) {
        const x = Math.round(X(i)) + 0.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - g.axisH); c.stroke();
        c.fillText(step === 'year' ? String(y) : step === 'week' ? `${day} ${MONTHS[m]}` : m === 0 ? String(y) : MONTHS[m], x, h - 8);
      }
      lastKey = key;
    }
    // pane separators
    c.strokeStyle = C.line; for (const p of panes.slice(1)) { c.beginPath(); c.moveTo(0, p.y + 0.5); c.lineTo(w, p.y + 0.5); c.stroke(); }
    c.beginPath(); c.moveTo(R + 0.5, 0); c.lineTo(R + 0.5, h - g.axisH); c.stroke();
    c.beginPath(); c.moveTo(0, h - g.axisH + 0.5); c.lineTo(w, h - g.axisH + 0.5); c.stroke();

    // main price axis
    c.textAlign = 'left'; c.fillStyle = C.muted;
    for (const t of niceTicks(ms.lo, ms.hi, 6)) {
      const y = Math.round(ms.Yt(t)) + 0.5; if (y < ms.top - 10 || y > ms.bot + 4) continue;
      c.strokeStyle = C.grid; c.beginPath(); c.moveTo(0, y); c.lineTo(R, y); c.stroke();
      const v = this.opt.scale === 'pct' ? `${(t * 100).toFixed(Math.abs(ms.hi - ms.lo) < 0.2 ? 1 : 0)}%` : this.opt.scale === 'log' ? Math.exp(t).toFixed(2) : t.toFixed(Math.abs(t) < 10 ? 2 : 1);
      c.fillText(v, R + 6, y + 3);
    }
    // clip to plot area for series
    c.save(); c.beginPath(); c.rect(0, 0, R, h - g.axisH); c.clip();

    // volume
    if (this.opt.volume) {
      let vmax = 0; for (let i = this.i0; i <= this.i1; i++) vmax = Math.max(vmax, B[i].v || 0);
      const p = panes[0], vb = p.y + p.h - 2, vt = p.y + p.h * 0.82;
      if (vmax > 0) for (let i = this.i0; i <= this.i1; i++) { const b = B[i]; const hh = ((b.v || 0) / vmax) * (vb - vt); c.fillStyle = b.c >= b.o ? 'rgba(32,201,151,.28)' : 'rgba(240,100,100,.28)'; c.fillRect(X(i) - bw * 0.35, vb - hh, Math.max(1, bw * 0.7), hh); }
    }
    // overlay bands
    for (const o of this.opt.overlays) if (!o.hidden && o.band) {
      c.beginPath(); let started = false;
      for (let i = this.i0; i <= this.i1; i++) { const y = ms.Y(o.band.up[i]); if (y == null) continue; if (!started) { c.moveTo(X(i), y); started = true; } else c.lineTo(X(i), y); }
      for (let i = this.i1; i >= this.i0; i--) { const y = ms.Y(o.band.lo[i]); if (y == null) continue; c.lineTo(X(i), y); }
      c.closePath(); c.fillStyle = o.fill || 'rgba(77,141,255,.07)'; c.fill();
    }
    // price
    const type = this.opt.type;
    if (type === 'candles' || type === 'ohlc') {
      for (let i = this.i0; i <= this.i1; i++) {
        const b = B[i], up = b.c >= b.o, col = up ? C.pos : C.neg, x = X(i);
        const yo = ms.Y(b.o), yc = ms.Y(b.c), yh = ms.Y(b.h), yl = ms.Y(b.l); if (yo == null || yc == null || yh == null || yl == null) continue;
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1;
        if (type === 'candles') {
          c.beginPath(); c.moveTo(Math.round(x) + 0.5, yh); c.lineTo(Math.round(x) + 0.5, yl); c.stroke();
          const bwid = Math.max(1, bw * 0.66); const top = Math.min(yo, yc), hh = Math.max(1, Math.abs(yc - yo));
          if (bw < 3) c.fillRect(x - 0.5, top, 1, hh); else if (up) { c.fillStyle = 'rgba(32,201,151,.85)'; c.fillRect(x - bwid / 2, top, bwid, hh); } else c.fillRect(x - bwid / 2, top, bwid, hh);
        } else {
          const t = Math.max(1.5, bw * 0.35);
          c.beginPath(); c.moveTo(x, yh); c.lineTo(x, yl); c.moveTo(x - t, yo); c.lineTo(x, yo); c.moveTo(x, yc); c.lineTo(x + t, yc); c.stroke();
        }
      }
    } else {
      c.beginPath(); for (let i = this.i0; i <= this.i1; i++) { const y = ms.Y(B[i].c); if (i === this.i0) c.moveTo(X(i), y); else c.lineTo(X(i), y); }
      if (type === 'area') {
        c.save(); c.lineTo(X(this.i1), ms.bot); c.lineTo(X(this.i0), ms.bot); c.closePath();
        const gr = c.createLinearGradient(0, ms.top, 0, ms.bot); gr.addColorStop(0, 'rgba(77,141,255,.28)'); gr.addColorStop(1, 'rgba(77,141,255,0)'); c.fillStyle = gr; c.fill(); c.restore();
        c.beginPath(); for (let i = this.i0; i <= this.i1; i++) { const y = ms.Y(B[i].c); if (i === this.i0) c.moveTo(X(i), y); else c.lineTo(X(i), y); }
      }
      c.strokeStyle = C.blue; c.lineWidth = 1.6; c.stroke();
    }
    // compare
    if (this.opt.compare) { c.beginPath(); let s = false; for (let i = this.i0; i <= this.i1; i++) { const y = ms.Y(this._cmp(i)); if (y == null) continue; if (!s) { c.moveTo(X(i), y); s = true; } else c.lineTo(X(i), y); } c.strokeStyle = this.opt.compare.color || '#B48CFF'; c.lineWidth = 1.4; c.setLineDash([5, 3]); c.stroke(); c.setLineDash([]); }
    // overlay lines
    for (const o of this.opt.overlays) {
      if (o.hidden) continue;
      for (const arr of o.band ? [o.band.up, o.band.lo, o.values].filter(Boolean) : [o.values]) {
        c.beginPath(); let s = false;
        for (let i = this.i0; i <= this.i1; i++) { const y = ms.Y(arr[i]); if (y == null) { s = false; continue; } if (!s) { c.moveTo(X(i), y); s = true; } else c.lineTo(X(i), y); }
        c.strokeStyle = o.color; c.lineWidth = o.width || 1.3; if (o.dash) c.setLineDash(o.dash); c.stroke(); c.setLineDash([]);
      }
    }
    // indicator panes
    for (const p of panes.slice(1)) {
      const s = p.spec, sc = this._paneScale(p);
      if (s.type === 'regime') {
        for (let i = this.i0; i <= this.i1; i++) { const k = s.states[i]; if (k == null) continue; c.fillStyle = s.colors[k]; c.globalAlpha = 0.75; c.fillRect(X(i) - bw / 2, p.y + 16, bw + 0.6, p.h - 20); }
        c.globalAlpha = 1; continue;
      }
      for (const gd of s.guides || []) { const y = Math.round(sc.Y(gd)) + 0.5; c.strokeStyle = C.line; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, y); c.lineTo(R, y); c.stroke(); c.setLineDash([]); }
      if (s.zero) { const y = Math.round(sc.Y(0)) + 0.5; c.strokeStyle = C.line; c.beginPath(); c.moveTo(0, y); c.lineTo(R, y); c.stroke(); }
      for (const ser of s.series) {
        if (ser.type === 'hist') {
          const y0 = sc.Y(Math.max(sc.lo, Math.min(sc.hi, 0)));
          for (let i = this.i0; i <= this.i1; i++) { const v = ser.values[i]; if (!fin(v)) continue; const y = sc.Y(v); c.fillStyle = v >= 0 ? 'rgba(32,201,151,.6)' : 'rgba(240,100,100,.6)'; c.fillRect(X(i) - bw * 0.35, Math.min(y, y0), Math.max(1, bw * 0.7), Math.abs(y - y0)); }
        } else {
          c.beginPath(); let st = false;
          for (let i = this.i0; i <= this.i1; i++) { const v = ser.values[i]; if (!fin(v)) { st = false; continue; } const y = sc.Y(v); if (!st) { c.moveTo(X(i), y); st = true; } else c.lineTo(X(i), y); }
          if (ser.type === 'area') { c.lineTo(X(this.i1), sc.Y(Math.max(sc.lo, 0))); c.lineTo(X(this.i0), sc.Y(Math.max(sc.lo, 0))); c.closePath(); c.fillStyle = ser.fill || 'rgba(240,100,100,.15)'; c.fill(); c.beginPath(); st = false; for (let i = this.i0; i <= this.i1; i++) { const v = ser.values[i]; if (!fin(v)) { st = false; continue; } const y = sc.Y(v); if (!st) { c.moveTo(X(i), y); st = true; } else c.lineTo(X(i), y); } }
          c.strokeStyle = ser.color || C.blue; c.lineWidth = ser.width || 1.3; if (ser.dash) c.setLineDash(ser.dash); c.stroke(); c.setLineDash([]);
        }
      }
    }
    c.restore();
    // pane axes
    c.font = mono; c.textAlign = 'left';
    for (const p of panes.slice(1)) {
      if (p.spec.type === 'regime') continue;
      const sc = this._paneScale(p); const fmt = p.spec.format || ((v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(1) : v.toFixed(3)));
      for (const t of niceTicks(sc.lo, sc.hi, 2)) { const y = sc.Y(t); if (y < sc.top || y > sc.bot) continue; c.fillStyle = C.muted; c.fillText(fmt(t), R + 6, y + 3); }
    }
    // selection
    if (this.sel) { const a = Math.min(this.sel.a, this.sel.b), b = Math.max(this.sel.a, this.sel.b); c.fillStyle = 'rgba(77,141,255,.12)'; c.fillRect(a, 0, b - a, h - g.axisH); c.strokeStyle = C.blue; c.strokeRect(a + 0.5, 0.5, b - a, h - g.axisH - 1); }
    // watermark for simulated data
    if (this.simulated) {
      c.save(); c.translate(R / 2, panes[0].h / 2); c.rotate(-0.18); c.textAlign = 'center'; c.font = '700 64px "IBM Plex Mono", monospace'; c.fillStyle = 'rgba(232,180,91,.10)'; c.fillText('SIMULATED', 0, 20); c.restore();
      c.fillStyle = C.warn; c.fillRect(R - 96, 6, 88, 18); c.fillStyle = '#1A1204'; c.font = '700 10px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.fillText('SIMULATED', R - 52, 19);
    }
    if (forExport) { c.fillStyle = C.muted; c.font = mono; c.textAlign = 'left'; c.fillText(`Compass · ${this.symbol} · ${String(B[this.i0].t).slice(0, 10)} → ${String(B[this.i1].t).slice(0, 10)}${this.simulated ? ' · SIMULATED' : ''}`, 8, h - 8); }

    // crosshair
    const hv = this.hover;
    if (hv && !forExport && hv.i >= this.i0 && hv.i <= this.i1) {
      const x = Math.round(X(hv.i)) + 0.5;
      c.strokeStyle = 'rgba(241,244,248,.35)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - g.axisH); c.stroke();
      if (hv.y != null && hv.y < h - g.axisH) { const y = Math.round(hv.y) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(R, y); c.stroke(); }
      c.setLineDash([]);
      const box = (text, bx, by, align = 'left') => { c.font = mono; const tw = c.measureText(text).width + 10; const x0 = align === 'center' ? bx - tw / 2 : bx; c.fillStyle = '#323B49'; c.fillRect(x0, by - 9, tw, 18); c.fillStyle = C.text; c.textAlign = 'left'; c.fillText(text, x0 + 5, by + 4); };
      box(String(B[hv.i].t).slice(0, 10), Math.min(Math.max(x, 40), R - 40), h - g.axisH / 2, 'center');
      if (hv.y != null) {
        const pane = panes.find((p) => hv.y >= p.y && hv.y < p.y + p.h);
        if (pane?.id === 'main' && hv.y <= ms.bot) { const t = ms.T(hv.y); box(this.opt.scale === 'pct' ? `${(t * 100).toFixed(2)}%` : (this.opt.scale === 'log' ? Math.exp(t) : t).toFixed(2), R + 1, hv.y); }
        else if (pane && pane.spec?.type !== 'regime') { const sc = this._paneScale(pane); const v = sc.T(hv.y); box((pane.spec.format || ((z) => z.toFixed(2)))(v), R + 1, hv.y); }
      }
    }
    this._legend(hv?.i ?? this.i1);
  }

  _legend(i) {
    const B = this.bars, b = B[i]; if (!b) return;
    const prev = B[i - 1]?.c, chg = prev ? b.c / prev - 1 : null;
    const f = (v, d = 2) => (fin(v) ? v.toFixed(d) : '—');
    const ov = this.opt.overlays.filter((o) => !o.hidden).map((o) => `<span><i class="sw" style="background:${o.color}"></i>${o.label} <b>${f(o.values?.[i] ?? o.band?.up?.[i])}</b></span>`).join('');
    const cmp = this.opt.compare ? `<span><i class="sw" style="background:${this.opt.compare.color || '#B48CFF'}"></i>${this.opt.compare.label} <b>${f(this.opt.compare.values[i])}</b></span>` : '';
    let html = `<span><b>${this.symbol}</b> ${String(b.t).slice(0, 10)}</span><span>O <b>${f(b.o)}</b></span><span>H <b>${f(b.h)}</b></span><span>L <b>${f(b.l)}</b></span><span>C <b>${f(b.c)}</b></span>${chg != null ? `<span style="color:${chg >= 0 ? 'var(--pos)' : 'var(--neg)'}">${chg >= 0 ? '+' : '−'}${Math.abs(chg * 100).toFixed(2)}%</span>` : ''}${ov}${cmp}`;
    this.legend.innerHTML = html;
    // pane legends
    const g = this._geom();
    this.paneLegends = this.paneLegends || new Map();
    for (const el of this.paneLegends.values()) el.hidden = true;
    for (const p of g.panes.slice(1)) {
      let el = this.paneLegends.get(p.id); if (!el) { el = document.createElement('div'); el.className = 'chart-legend'; el.setAttribute('aria-hidden', 'true'); this.host.append(el); this.paneLegends.set(p.id, el); }
      el.hidden = false; el.style.top = `${p.y + 2}px`;
      const s = p.spec;
      el.innerHTML = s.type === 'regime' ? `<span>${s.label} <b>${s.names?.[s.states[i]] ?? '—'}</b></span>` : `<span>${s.label}</span>${s.series.map((x) => `<span><i class="sw" style="background:${x.color || 'var(--blue)'}"></i>${x.label || ''} <b>${(s.format || ((v) => f(v)))(x.values[i]) ?? '—'}</b></span>`).join('')}`;
    }
    this.onHover?.(i);
  }

  // ---------- interaction ----------
  _wire() {
    const host = this.host, pos = (e) => { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    host.addEventListener('pointermove', (e) => {
      const p = pos(e), g = this._geom();
      this.pointers.has(e.pointerId) && this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; const d = Math.abs(a.x - b.x); if (this.pinch) { this._zoom(this.pinch.d / Math.max(20, d), (a.x + b.x) / 2); } this.pinch = { d }; return; }
      if (this.drag) { const di = (this.drag.x - p.x) / g.bw; const span = this.drag.i1 - this.drag.i0; let a = Math.round(this.drag.i0 + di); a = Math.max(0, Math.min(this.bars.length - 1 - span, a)); this.i0 = a; this.i1 = a + span; }
      if (this.sel) this.sel.b = p.x;
      this.hover = { i: Math.max(this.i0, Math.min(this.i1, g.I(p.x))), y: p.y };
      this.draw();
    });
    host.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
    host.addEventListener('pointerdown', (e) => {
      host.setPointerCapture?.(e.pointerId); const p = pos(e); this.pointers.set(e.pointerId, p);
      if (this.pointers.size > 1) { this.drag = null; this.sel = null; return; }
      if (e.shiftKey) this.sel = { a: p.x, b: p.x }; else this.drag = { x: p.x, i0: this.i0, i1: this.i1 };
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null;
      if (this.sel) { const g = this._geom(); const a = g.I(Math.min(this.sel.a, this.sel.b)), b = g.I(Math.max(this.sel.a, this.sel.b)); this.sel = null; if (b - a >= 5) this.setRange(a, b); else this.draw(); }
      this.drag = null;
    };
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    host.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this._pan(e.deltaX / this._geom().bw); } else this._zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, p.x); }, { passive: false });
    host.addEventListener('dblclick', () => this.range('1Y'));
    host.addEventListener('keydown', (e) => {
      const span = this.i1 - this.i0;
      if (e.key === 'ArrowLeft') this._pan(-Math.max(1, span * 0.1)); else if (e.key === 'ArrowRight') this._pan(Math.max(1, span * 0.1));
      else if (e.key === '+' || e.key === '=') this._zoom(1 / 1.25, null); else if (e.key === '-') this._zoom(1.25, null);
      else if (e.key === 'Home') this.setRange(0, span); else if (e.key === 'End') this.setRange(this.bars.length - 1 - span, this.bars.length - 1);
      else return;
      e.preventDefault();
    });
  }
  _pan(d) { const span = this.i1 - this.i0; let a = Math.round(this.i0 + d); a = Math.max(0, Math.min(this.bars.length - 1 - span, a)); this.i0 = a; this.i1 = a + span; this.draw(); }
  _zoom(f, x) {
    const g = this._geom(), n = this.bars.length, span = this.i1 - this.i0;
    const ns = Math.max(10, Math.min(n - 1, Math.round(span * f)));
    const anchor = x == null ? this.i1 : Math.max(this.i0, Math.min(this.i1, g.I(x)));
    const frac = (anchor - this.i0) / Math.max(1, span);
    let a = Math.round(anchor - frac * ns); a = Math.max(0, Math.min(n - 1 - ns, a));
    this.i0 = a; this.i1 = a + ns; this.draw();
  }
}
