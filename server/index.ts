import { createServer, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createSnapshot, applyBid, createBidPatch, type Dataset, type Snapshot } from '../shared/market.ts';
const root = resolve('dist');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const markets: Record<Dataset, Snapshot> = {standard:createSnapshot(),large:createSnapshot(Date.now(),'large')};
const clients = new Map<ServerResponse, Dataset>();
const frame = (value: unknown, revision: number) => 'id: ' + revision + '\ndata: ' + JSON.stringify(value) + '\n\n';
let counter = 0;
const timer = setInterval(() => {
  for (const dataset of ['standard','large'] as const) {
    const previous = markets[dataset];
    const listing = previous.listings[counter % previous.listings.length];
    const next = applyBid(previous, listing.id, 5 + (counter % 5) * 5);
    markets[dataset] = next;
    const patch = createBidPatch(previous, next);
    if (!patch) continue;
    const message = frame(patch, patch.revision);
    for (const [client, subscribed] of clients) {
      if (subscribed !== dataset) continue;
      if (!client.write(message)) { clients.delete(client); client.end(); }
    }
  }
  counter += 1;
}, 2400);
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const url = new URL(req.url ?? '/', 'http://localhost');
  const selection = url.searchParams.get('dataset');
  if (selection && selection !== 'standard' && selection !== 'large' && url.pathname.startsWith('/api/')) { res.writeHead(400).end('Unknown dataset'); return; }
  const dataset: Dataset = selection === 'large' ? 'large' : 'standard';
  if (req.method !== 'GET') { res.writeHead(405, {Allow:'GET'}).end(); return; }
  if (url.pathname === '/api/snapshot') {
    res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(markets[dataset])); return;
  }
  if (url.pathname === '/api/events') {
    if (clients.size >= 100) { res.writeHead(503).end('Too many connections'); return; }
    res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 2000\n' + frame(markets[dataset], markets[dataset].revision)); clients.set(res,dataset);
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
function shutdown() { clearInterval(timer); for (const client of clients.keys()) client.end(); server.close(); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
