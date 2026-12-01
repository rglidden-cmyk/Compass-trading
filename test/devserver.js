// Local dev server for the tests: the production server (server.js) on a chosen port.
// Usage: node test/devserver.js [port]
import http from 'node:http';
import { createHandler, loadRoutes } from '../server.js';

const port = Number(process.argv[2] || 3000);
http.createServer(createHandler(await loadRoutes())).listen(port, () => console.log(`Compass dev server on http://localhost:${port}`));
