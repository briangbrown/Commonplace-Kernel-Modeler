// Can a worker with its own policy hold a two-way line to a local address, and what does the browser ask?
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const dir = new URL('./tab/', import.meta.url).pathname; const types = { '.html': 'text/html', '.js': 'text/javascript' };
const PAGE = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const app = (port) => https.createServer({ key: fs.readFileSync('tab-key.pem'), cert: fs.readFileSync('tab-cert.pem') }, (q, r) => { const f = path.join(dir, q.url === '/' ? 'page.html' : path.basename(q.url)); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'Content-Type': types[path.extname(f)], 'Content-Security-Policy': f.endsWith('link.js') ? "default-src 'none'; connect-src http://127.0.0.1:8922" : PAGE }).end(fs.readFileSync(f)); }).listen(port, '127.0.0.1');
const allowed = 'https://localhost:8921'; const seen = []; let line = null; const waiting = new Map();
const server = http.createServer((q, r) => { const c = []; q.on('data', (x) => c.push(x)); q.on('end', () => { const origin = q.headers.origin ?? '-'; seen.push(q.method + ' ' + q.url + ' origin ' + origin); if (origin !== allowed) return r.writeHead(403).end(); r.setHeader('Access-Control-Allow-Origin', allowed); r.setHeader('Vary', 'Origin'); if (q.method === 'OPTIONS') return r.writeHead(204, { 'Access-Control-Allow-Methods': 'POST' }).end(); const body = JSON.parse(Buffer.concat(c).toString() || '{}'); if (q.url === '/listen') { if (body.code !== '482913') return r.writeHead(403).end(); r.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' }); r.flushHeaders(); line = r; return; } if (q.url === '/answer') { waiting.get(body.id)?.(body.value.length); waiting.delete(body.id); return r.writeHead(204).end(); } r.writeHead(200).end('{}'); }); }).listen(8922, '127.0.0.1');
let id = 0; const call = (size) => new Promise((done) => { waiting.set(++id, done); line.write(JSON.stringify({ id, size }) + '\n'); });
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
async function round(name, launch, grant) {
  const b = await chromium.launch(launch); const ctx = await b.newContext(); if (grant) try { await ctx.grantPermissions(grant, { origin: allowed }); } catch (e) { console.log('grant failed:', e.message.split('\n')[0]); }
  const p = await ctx.newPage(); await p.goto(allowed + '/'); await p.waitForFunction(() => window.ready);
  console.log('\n== ' + name + ' | browser ' + b.version() + ' | secure ' + (await p.evaluate(() => isSecureContext)) + ' | permission ' + JSON.stringify(await p.evaluate(() => permission())));
  console.log('page itself:', await p.evaluate(() => pageFetch('http://127.0.0.1:8922/hello')), '| violations', await p.evaluate(() => violations));
  console.log('worker, third address:', JSON.stringify(await p.evaluate(() => ask({ post: 'http://127.0.0.1:8924/x' }))));
  console.log('worker, wrong code:', JSON.stringify(await p.evaluate(() => ask({ listen: 'http://127.0.0.1:8922/listen', answer: 'http://127.0.0.1:8922/answer', body: { code: '000000' } }))));
  const open = await p.evaluate(() => ask({ listen: 'http://127.0.0.1:8922/listen', answer: 'http://127.0.0.1:8922/answer', body: { code: '482913' } })); console.log('worker, right code:', JSON.stringify(open));
  if (open === 'open') for (const size of [1e3, 1e5, 1e6]) { const ms = []; for (let i = 0; i < 15; i++) { const t = performance.now(); await call(size); ms.push(performance.now() - t); } console.log('question and answer of ' + size + ' bytes, median ms', median(ms).toFixed(1)); }
  console.log('permission after', JSON.stringify(await p.evaluate(() => permission())));
  if (open === 'open') { line.end(); await new Promise((r) => setTimeout(r, 200)); console.log('server closes the line, page learns:', JSON.stringify(await p.evaluate(() => events))); }
  if (name === 'plain') { const q = await ctx.newPage(); await q.goto('https://localhost:8923/'); await q.waitForFunction(() => window.ready); console.log('another site with the right code:', JSON.stringify(await q.evaluate(() => ask({ listen: 'http://127.0.0.1:8922/listen', answer: 'http://127.0.0.1:8922/answer', body: { code: '482913' } })))); }
  await b.close();
}
const a1 = app(8921), a2 = app(8923); const args = ['--no-proxy-server', '--ignore-certificate-errors'];
await round('plain', { args });
const pub = [...args, '--ip-address-space-overrides=127.0.0.1:8921=public'];
await round('page counts as public', { args: pub });
await round('page counts as public, new headless', { args: pub, channel: 'chromium' });
await round('page counts as public, granted', { args: pub, channel: 'chromium' }, ['local-network-access']);
console.log('\n' + [...new Set(seen)].join('\n'));
a1.close(); a2.close(); server.close(); process.exit(0);
