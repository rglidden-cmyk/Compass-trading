// Local dev server: serves the static app and routes /api/* to the same handlers Vercel runs.
// Usage: node test/devserver.js [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const port = Number(process.argv[2] || 3000);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const routes = {
  '/api/market': (await import('../api/market.js')).default,
  '/api/fundamentals': (await import('../api/fundamentals.js')).default,
  '/api/ask': (await import('../api/ask.js')).default,
  '/api/status': (await import('../api/status.js')).default,
};

http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (routes[path]) {
    if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      try { req.body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { req.body = {}; }
    }
    return routes[path](req, res);
  }
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  // Separator-agnostic so the guard also works on Windows paths.
  if (!file.startsWith(root) || /[\\/](api|test)[\\/]/.test(file.slice(root.length - 1))) { res.statusCode = 404; return res.end('Not found'); }
  try {
    const data = await readFile(file);
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch { res.statusCode = 404; res.end('Not found'); }
}).listen(port, () => console.log(`Compass dev server on http://localhost:${port}`));
