// Paints the sea of ui/fan.js on the graphics chip: smooth water with real light on it. No libraries.
// The shape comes from the caller; this file only draws it. Returns null where WebGL 2 is missing, and ui/fan.js then draws it plainly.
const BASE = `#version 300 es
precision highp float; precision highp sampler2D;
`;
const WATER_V = `${BASE}
in vec2 g; // how far along the strategy, and which strategy
uniform sampler2D heights; uniform vec2 grid, view; uniform vec4 turn, place; uniform float size, deep, lens; uniform vec2 mid;
out vec3 at, slope; out vec2 cell;
vec4 w(float t) { float a = t * t, b = a * t; return vec4(-t + 2. * a - b, 2. - 5. * a + 3. * b, t + 4. * a - 3. * b, b - a) * .5; }
vec4 dw(float t) { float a = t * t; return vec4(-1. + 4. * t - 3. * a, -10. * t + 9. * a, 1. + 8. * t - 9. * a, 3. * a - 2. * t) * .5; }
void main() {
  vec2 o = min(floor(g), grid - 2.), f = g - o; vec4 u = w(f.x), v = w(f.y), du = dw(f.x), dv = dw(f.y); float y = 0., yj = 0., yi = 0.;
  for (int b = 0; b < 4; b++) for (int a = 0; a < 4; a++) { // a smooth surface through every point of every strategy
    float s = texelFetch(heights, ivec2(clamp(o + vec2(a - 1, b - 1), vec2(0), grid - 1.)), 0).r;
    y += s * u[a] * v[b]; yj += s * du[a] * v[b]; yi += s * u[a] * dv[b];
  }
  float x = (g.x / (grid.x - 1.) - .5) * 2., z = (.5 - g.y / (grid.y - 1.)) * deep;
  at = vec3(x, y, z); slope = vec3(yj * (grid.x - 1.) * .5, 0., -yi * (grid.y - 1.) / deep); cell = g;
  float X = x * turn.x - z * turn.y, Z = x * turn.y + z * turn.x, Y = y * turn.z + Z * turn.w, D = lens / (lens + Z * turn.z - y * turn.w);
  vec2 p = (mid + vec2(X, -Y) * D * size) * place.xy + place.zw;
  gl_Position = vec4(p / view * vec2(2, -2) + vec2(-1, 1), clamp((Z * turn.z - y * turn.w) * .25, -.99, .99), 1);
}`;
const WATER_F = `${BASE}
in vec3 at, slope; in vec2 cell; uniform vec2 grid; uniform vec4 turn; uniform vec3 lamp; uniform float time, last, wide, deep; uniform sampler2D heights; out vec4 o;
float level(vec2 xz) { return texture(heights, (vec2((xz.x * .5 + .5) * (grid.x - 1.), (.5 - xz.y / deep) * (grid.y - 1.)) + .5) / grid).r; }
float shade(vec3 l) { // how much of the light reaches this spot past the waves around it
  float s = 1.; for (int k = 1; k < 13; k++) { float d = float(k * k) * .0055 + .02 * float(k); vec3 p = at + l * d; if (abs(p.x) > 1. || abs(p.z) > deep * .5) break; s = min(s, 1. - smoothstep(-.01, .06 + d * .22, level(p.xz) - p.y)); }
  return s;
}
void main() {
  if (cell.x > last) discard;
  float a = at.x * 21. + at.z * 9. + time * 1.3, b = at.x * -13. + at.z * 27. - time * 1.7, c = at.x * 47. + at.z * 38. + time * 2.3;
  vec2 fine = vec2(cos(a) * .11 - cos(b) * .08 + cos(c) * .07, cos(a) * .05 + cos(b) * .13 + cos(c) * .06); // small waves on the big ones
  vec3 n = normalize(vec3(-slope.x * .72 + fine.x, 1., -slope.z * .72 + fine.y)), eye = normalize(vec3(-turn.y * turn.z, turn.w + .12, -turn.x * turn.z));
  vec3 moon = normalize(vec3(-.62, .6, .22)), back = normalize(vec3(.5, .4, .8));
  float h = clamp(.36 + at.y * .62, 0., 1.), q = cell.y / (grid.y - 1.);
  vec3 deep = vec3(.012, .07, .3), sea = vec3(.03, .28, .92), crest = vec3(.34, .84, 1.);
  vec3 body = h < .55 ? mix(deep, sea, smoothstep(0., .55, h)) : mix(sea, crest, smoothstep(.55, 1., h));
  float lit = max(dot(n, moon), 0.), rim = pow(1. - max(dot(n, eye), 0.), 3.);
  float sun = mix(.3, 1., shade(moon)), pit = clamp(.75 + (at.y - (level(at.xz + vec2(.09, 0)) + level(at.xz - vec2(.09, 0)) + level(at.xz + vec2(0, .12)) + level(at.xz - vec2(0, .12))) * .25) * 2.8, .42, 1.2); // hollows are darker
  vec3 col = body * (.5 * pit + 1.35 * lit * sun * mix(.6, 1., pit)) + vec3(.1, .4, .95) * rim * .5 * pit;
  col += vec3(.7, .9, 1.) * pow(max(dot(n, normalize(moon + eye)), 0.), 70.) * .8 * sun + vec3(.35, .65, 1.) * pow(max(dot(n, normalize(back + eye)), 0.), 34.) * .3;
  float e = fwidth(cell.y), row = abs(fract(cell.y + .5) - .5); // each strategy keeps its own fine line
  col += vec3(.25, .6, 1.) * (1. - smoothstep(e * .4, e * 1.5, row)) * clamp(.3 / e, 0., 1.) * (.1 + .3 * q);
  vec3 to = lamp - at; float d = dot(to * vec3(1., .7, 1.), to * vec3(1., .7, 1.)); vec3 l = normalize(to); // the lantern lights the water near it
  float warm = (.22 + max(dot(n, l), 0.)) / (1. + 13. * d);
  col = mix(col, vec3(1., .52, .13) * (.25 + warm), clamp(warm * 1.25, 0., .92)) + vec3(1., .66, .28) * pow(max(dot(n, normalize(l + eye)), 0.), 48.) * 1.3 / (1. + 7. * d);
  col *= mix(.55, 1., smoothstep(0., .55, q)); // the far side sinks into the night
  float edge = smoothstep(0., wide, cell.x) * smoothstep(0., 7., cell.y + 1.2) * smoothstep(-.02, .06, (last - cell.x) / grid.x + .02);
  col = col / (1. + max(max(col.r, col.g), col.b) * .22);
  o = vec4(col * edge, edge);
}`;
const FLAT_V = `${BASE}
in vec2 p; in vec4 q; uniform vec2 view; out vec4 k; void main() { k = q; gl_Position = vec4(p / view * vec2(2, -2) + vec2(-1, 1), 0, 1); }`;
const LINE_F = `${BASE}
in vec4 k; uniform int kind; out vec4 o; // k: across -1..1, fade at the start, light from the lantern
void main() {
  float a = abs(k.x);
  if (kind == 0) { float s = (1. - k.x) * (1. - k.x) * k.y; o = vec4(mix(vec3(.03, .17, .55), vec3(1., .56, .18), k.z) * s, s) * (.42 + .22 * k.z); }
  else { float s = (1. - smoothstep(1. - fwidth(k.x) * 1.5, 1., a)) * k.y; o = vec4(mix(vec3(1., .76, .4), vec3(1., .93, .74), max(k.z, 1. - a * 1.6)) * s, s); }
}`;
const DOT_V = `${BASE}
in vec2 p; in vec4 q; uniform vec2 view; uniform float dpr; out vec4 k; void main() { k = q; gl_PointSize = q.x * dpr; gl_Position = vec4(p / view * vec2(2, -2) + vec2(-1, 1), 0, 1); }`;
const DOT_F = `${BASE}
in vec4 k; out vec4 o; // k: size, strength, 0 star / 1 spark / 2 lantern / 3 glow along the line
void main() {
  float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float f = 1. - d;
  if (k.z > 2.5) { float s = f * f * k.y; o = vec4(vec3(1., .6, .2) * s, s); }
  else if (k.z > 1.5) { float s = f * f * f * .5 + exp(-d * d * 60.) * .8 + exp(-d * d * 900.) * 1.5; o = vec4(mix(vec3(1., .58, .2), vec3(1., .97, .88), clamp(exp(-d * d * 260.) * 1.3, 0., 1.)) * s, s) * k.y; }
  else { float s = f * f * k.y; o = vec4(mix(vec3(.84, .92, 1.), vec3(1., .72, .36), k.z) * s, s); }
}`;

// Without a real graphics chip the browser imitates one, slowly. The plain drawing is better there. Asked on a spare canvas, as one canvas keeps its first kind.
function chip() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), info = gl?.getExtension('WEBGL_debug_renderer_info');
  const ok = !!gl && !(info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return ok;
}

export function seaPainter(cv, rows, cols) {
  if (!chip()) return null;
  const gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const J = (cols - 1) * 4 + 1, I = (rows - 1) * 3 + 1, SUB = 6, P = (cols - 1) * SUB + 1;
  let water, line, dots, mesh, count, tex, buf;
  const program = (v, f) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(p, k)) });
    return { p, u };
  };
  function build() {
    water = program(WATER_V, WATER_F); line = program(FLAT_V, LINE_F); dots = program(DOT_V, DOT_F);
    if (!water || !line || !dots) return false;
    const g = new Float32Array(J * I * 2), ix = new Uint32Array((J - 1) * (I - 1) * 6);
    for (let i = 0, k = 0; i < I; i++) for (let j = 0; j < J; j++) { g[k++] = j / 4; g[k++] = i / 3; }
    for (let i = 0, k = 0; i < I - 1; i++) for (let j = 0; j < J - 1; j++) { const a = i * J + j; ix.set([a, a + 1, a + J, a + 1, a + J + 1, a + J], k); k += 6; }
    count = ix.length; mesh = gl.createVertexArray(); gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, g, gl.STATIC_DRAW);
    const a = gl.getAttribLocation(water.p, 'g'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    buf = gl.createBuffer(); return true;
  }
  if (!build()) return null;
  // After the device takes the chip away (sleep, too many tabs) and gives it back, everything is made again.
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
  cv.addEventListener('webglcontextrestored', build);

  const flat = (prog, data, mode, n) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (const [name, size, off] of [['p', 2, 0], ['q', 4, 8]]) { const a = gl.getAttribLocation(prog.p, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 24, off); }
    gl.drawArrays(mode, 0, n);
  };
  const ex = new Float32Array(P), ey = new Float32Array(P), strip = new Float32Array(P * 12);

  /** s: { w, h, dpr, heights, yaw, pitch, size, deep, lens, mid, place, time, last, lamp, front: {x, y}, stars, sparks } */
  return function paint(s) {
    if (gl.isContextLost()) return;
    const { w, h, front } = s, cs = Math.cos(s.pitch), sn = Math.sin(s.pitch);
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND);
    const sprites = (list, over = gl.ONE) => { if (!list.length) return; gl.useProgram(dots.p); gl.uniform2f(dots.u.view, w, h); gl.uniform1f(dots.u.dpr, s.dpr); gl.blendFunc(gl.ONE, over); flat(dots, new Float32Array(list), gl.POINTS, list.length / 6); };
    gl.disable(gl.DEPTH_TEST); sprites(s.stars);
    // The front line, made smooth in the same way as the water.
    const pick = (a, j) => a[Math.max(0, Math.min(cols - 1, j))];
    for (let n = 0; n < P; n++) {
      const j = Math.min(cols - 2, Math.floor(n / SUB)), t = n / SUB - j, a = t * t, b = a * t, k = [-t + 2 * a - b, 2 - 5 * a + 3 * b, t + 4 * a - 3 * b, b - a]; let x = 0, y = 0;
      for (let m = 0; m < 4; m++) { x += pick(front.x, j + m - 1) * k[m]; y += pick(front.y, j + m - 1) * k[m]; }
      ex[n] = x / 2; ey[n] = y / 2;
    }
    const at = Math.min(s.last, s.lamp * (cols - 1)) * SUB, lx0 = Math.min(P - 2, Math.floor(at)), r = at - lx0, lx = ex[lx0] + (ex[lx0 + 1] - ex[lx0]) * r, ly = ey[lx0] + (ey[lx0 + 1] - ey[lx0]) * r, n = Math.max(2, Math.min(P, Math.ceil(s.last * SUB) + 1));
    const shine = (k) => Math.exp(-(((k - at) / (9 * SUB)) ** 2)), fade = (k) => Math.min(1, k / (2.5 * SUB)), end = (k) => Math.min(1, (n - 1 - k) / (3 * SUB));
    const ribbon = (kind, half) => {
      for (let k = 0, o = 0; k < n; k++) {
        let nx = 0, ny = 1;
        if (kind) { const a = Math.max(0, k - 1), b = Math.min(P - 1, k + 1), dx = ex[b] - ex[a], dy = ey[b] - ey[a], d = Math.hypot(dx, dy) || 1; nx = -dy / d; ny = dx / d; }
        for (const side of [-1, 1]) { const m = kind ? side * half : side < 0 ? 0 : half; strip.set([ex[k] + nx * m, ey[k] + ny * m, kind ? side : side < 0 ? 0 : 1, kind ? fade(k) : fade(k) * end(k), shine(k), 0], o); o += 6; }
      }
      gl.useProgram(line.p); gl.uniform2f(line.u.view, w, h); gl.uniform1i(line.u.kind, kind); flat(line, strip.subarray(0, n * 12), gl.TRIANGLE_STRIP, n * 2);
    };
    const glow = []; for (let k = 0; k < n; k++) glow.push(ex[k], ey[k], Math.min(46, w * 0.085) * (1 + 0.5 * shine(k)), fade(k) * (0.075 + 0.05 * shine(k)), 3, 0); // round, so bends stay soft
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); ribbon(0, h * 0.24); // light falling into the dark below the front edge
    gl.useProgram(water.p); const u = water.u; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, s.heights);
    gl.uniform2f(u.grid, cols, rows); gl.uniform2f(u.view, w, h); gl.uniform4f(u.turn, Math.cos(s.yaw), Math.sin(s.yaw), cs, sn); gl.uniform4fv(u.place, s.place); gl.uniform2fv(u.mid, s.mid);
    gl.uniform1f(u.size, s.size); gl.uniform1f(u.time, s.time); gl.uniform1f(u.last, s.last); gl.uniform1f(u.wide, 9); gl.uniform1f(u.deep, s.deep); gl.uniform1f(u.lens, s.lens);
    const f = (rows - 1) * cols, j0 = Math.min(cols - 2, Math.floor(at / SUB)), jr = at / SUB - j0;
    gl.uniform3f(u.lamp, (at / SUB / (cols - 1) - 0.5) * 2, s.heights[f + j0] * (1 - jr) + s.heights[f + j0 + 1] * jr + 0.13, -s.deep / 2 - 0.02);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(mesh); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); sprites(glow, gl.ONE_MINUS_SRC_ALPHA); ribbon(2, w < 500 ? 1.8 : 2.8);
    sprites([...s.sparks(ex, ey, n), lx, ly, Math.min(230, w * 0.32), 1, 2, 0]);
  };
}
