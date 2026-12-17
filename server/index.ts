import { createServer, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createSnapshot, applyBid } from '../shared/market.ts';
const root = resolve('dist');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
let snapshot = createSnapshot();
const clients = new Set<ServerResponse>();
const frame = () => 'id: ' + snapshot.revision + '\ndata: ' + JSON.stringify(snapshot) + '\n\n';
let counter = 0;
const timer = setInterval(() => {
  const listing = snapshot.listings[counter++ % snapshot.listings.length];
  snapshot = applyBid(snapshot, listing.id, 5 + (counter % 5) * 5);
  for (const client of clients) {
    if (!client.write(frame())) { clients.delete(client); client.end(); }
  }
}, 2400);
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method !== 'GET') { res.writeHead(405, {Allow:'GET'}).end(); return; }
  if (url.pathname === '/api/snapshot') {
    res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(snapshot)); return;
  }
  if (url.pathname === '/api/events') {
    if (clients.size >= 100) { res.writeHead(503).end('Too many connections'); return; }
    res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 2000\n' + frame()); clients.add(res);
    res.on('close', () => clients.delete(res)); return;
  }
  if (url.pathname.startsWith('/api/')) { res.writeHead(404).end(); return; }
  try {
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(path);
    res.writeHead(200, {'Content-Type':types[extname(path)] ?? 'application/octet-stream'}).end(body);
  } catch { res.writeHead(404).end('Not found. Build the frontend with npm run build or run npm run dev.'); }
});
const port = Number(process.env.PORT ?? 4174);
server.listen(port, '127.0.0.1', () => console.log('MarketPulse API: http://127.0.0.1:' + port));
function shutdown() { clearInterval(timer); for (const client of clients) client.end(); server.close(); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
