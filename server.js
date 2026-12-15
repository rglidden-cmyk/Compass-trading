// Compass Verify server: the checker page + /api/verify, with security headers, gzip and caching.
// Runs on any Node 22 host. Usage: npm start (PORT env or first argument, default 3000).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Content-Security-Policy: everything from this origin, no inline or eval scripts, no framing. */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // the app sets inline style="" attributes for bars and chart sizes
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * The Fortnite hub (/fortnite/) is a separate, personal page that reads game data in the browser: fortnite-api.com
 * (shop, map, news, player stats), CitoAPI (tournaments) and api-fortnite.com (season, replay files), with pictures
 * from fortnite-api.com and Epic's CDNs. It keeps every other rule above; only these hosts are added for it.
 */
export const HUB_IMG_HOSTS = ['https://fortnite-api.com', 'https://*.fortnite-api.com', 'https://cdn2.unrealengine.com', 'https://*.epicgames.com'];
export const HUB_API_HOSTS = ['https://fortnite-api.com', 'https://api.citoapi.com', 'https://prod.api-fortnite.com'];
export const HUB_CSP = CSP
  .replace("img-src 'self' data: blob:", `img-src 'self' data: blob: ${HUB_IMG_HOSTS.join(' ')}`)
  .replace("connect-src 'self'", `connect-src 'self' ${HUB_API_HOSTS.join(' ')}`);
export const HUB_PREFIX = '/fortnite/';

export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.txt', '.json', '.xml']);
/** The only JSON files served: Compass's own published research records (shown on the page). */
const PUBLIC_JSON = new Set(['research/holdouts.json', 'research/paper.json', 'research/zoo.json', 'research/universe.json', 'research/universe-crosscheck.json', 'research/shortcuts.json']);

/**
 * Only these public files are ever served: known asset types, no dot-paths (.env, .git), and nothing from
 * server or test folders. Returns the absolute file path, or null.
 */
export function publicFile(urlPath, root = ROOT) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (p === '/' || p === '') p = '/index.html';
  else if (p.endsWith('/')) p += 'index.html'; // a folder's own page, e.g. /fortnite/
  if (!TYPES[extname(p)] || p.includes('\0')) return null;
  const segs = p.split('/').filter(Boolean);
  if (segs.some((s) => s.startsWith('.') || s === '..')) return null;
  if (['api', 'test', 'node_modules'].includes(segs[0])) return null;
  if (segs.length === 1 && /^(server|package|package-lock)\./.test(segs[0])) return null;
  if (extname(p) === '.txt' && segs[0] !== 'vendor' && p !== '/robots.txt') return null; // licences and robots.txt only
  if (extname(p) === '.json' && !PUBLIC_JSON.has(segs.join('/'))) return null; // only the published research records
  if (extname(p) === '.xml' && p !== '/sitemap.xml') return null; // the sitemap only
  const file = normalize(join(root, ...segs));
  return file.startsWith(normalize(root.endsWith(sep) ? root : root + sep)) ? file : null;
}

/** Cache policy: the page always revalidates; vendored, versioned assets are cached for a week. */
const cacheFor = (file) => (file.includes(`${sep}vendor${sep}`) ? 'public, max-age=604800' : 'no-cache');

export async function loadRoutes() {
  return {
    '/api/verify': (await import('./api/verify.js')).default,
    '/api/market': (await import('./api/market.js')).default,
  };
}

export function createHandler(routes, root = ROOT) {
  const gzCache = new Map();
  return async function handle(req, res) {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    const path = new URL(req.url, 'http://x').pathname;
    if (path === HUB_PREFIX.slice(0, -1)) { res.statusCode = 308; res.setHeader('Location', HUB_PREFIX); return res.end(); }
    if (path.startsWith(HUB_PREFIX)) res.setHeader('Content-Security-Policy', HUB_CSP);
    if (routes[path]) {
      // Compress larger JSON answers (price history can be hundreds of KB).
      if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        const end = res.end.bind(res);
        res.end = (body, ...rest) => {
          if (body && !res.headersSent && Buffer.byteLength(body) > 1024) {
            const z = gzipSync(body);
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Content-Length', z.length);
            return end(z, ...rest);
          }
          return end(body, ...rest);
        };
      }
      if (req.method === 'POST') {
        const chunks = [];
        let size = 0;
        const limit = path === '/api/verify' ? 2 * 1024 * 1024 : 64 * 1024;
        for await (const c of req) { size += c.length; if (size > limit) { res.statusCode = 413; return res.end('{"error":"Too large"}'); } chunks.push(c); }
        try { req.body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { req.body = {}; }
      }
      return routes[path](req, res);
    }
    const file = publicFile(path, root);
    if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) { res.statusCode = 404; return notFound(res, root); }
    try {
      const st = await stat(file);
      const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', cacheFor(file));
      res.setHeader('Content-Type', TYPES[extname(file)]);
      if (req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
      let data = await readFile(file);
      res.setHeader('Vary', 'Accept-Encoding');
      if (COMPRESS.has(extname(file)) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        const key = `${file}|${etag}`;
        if (!gzCache.has(key)) gzCache.set(key, gzipSync(data, { level: 9 }));
        data = gzCache.get(key);
        res.setHeader('Content-Encoding', 'gzip');
      }
      res.setHeader('Content-Length', data.length);
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      // A published research record that doesn't exist yet (e.g. the paper record before its first day) is "null".
      if (extname(file) === '.json') { res.setHeader('Content-Type', TYPES['.json']); res.setHeader('Cache-Control', 'no-cache'); return res.end('null'); }
      res.statusCode = 404; return notFound(res, root);
    }
  };
}

/** The branded "off the chart" page for anything that isn't there (plain text if the page itself is missing). */
async function notFound(res, root) {
  try { const html = await readFile(join(root, '404.html')); res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-cache'); return res.end(html); } catch { return res.end('Not found'); }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1]);
if (isMain) {
  // Keys can live in a local .env file (git-ignored). Real environment variables win over the file.
  // The test server (test/devserver.js) never reads it, so tests always run on demo data.
  try { process.loadEnvFile(join(ROOT, '.env')); console.log('Loaded settings from .env'); } catch { /* no .env: environment variables only */ }
  const port = Number(process.env.PORT || process.argv[2] || 3000);
  const handler = createHandler(await loadRoutes());
  http.createServer(handler).listen(port, () => console.log(`Compass on http://localhost:${port}`));
}
