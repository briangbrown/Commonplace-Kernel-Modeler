// Does the runner's frame still load when a service worker serves the application offline?
// Run: NODE_OPTIONS= node offline.mjs
import http from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const STRICT = "default-src 'none'; script-src 'self'; connect-src 'self'; frame-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'";
const RUNNER = "sandbox allow-scripts; default-src 'none'; script-src 'self' blob:; worker-src blob:; frame-ancestors 'self'";
const FILES = {
  '/': ['text/html', '<!doctype html><title>page</title><body><script src="page.js"></script>', STRICT],
  '/page.js': ['text/javascript', `
    window.ready = navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => navigator.serviceWorker.controller || new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r)));
    window.run = () => new Promise((resolve) => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.src = 'runner.html'; f.hidden = true;
      const t = setTimeout(() => { f.remove(); resolve('the frame never answered'); }, 3000);
      addEventListener('message', function hear(e) { if (e.source !== f.contentWindow) return; clearTimeout(t); removeEventListener('message', hear); f.remove(); resolve('ran, answer ' + e.data); }); document.body.append(f); });`, STRICT],
  '/runner.html': ['text/html', '<!doctype html><script src="runner.js"></script>', RUNNER],
  '/runner.js': ['text/javascript', `const w = new Worker(URL.createObjectURL(new Blob(['postMessage(6 * 7)']))); w.onmessage = (e) => parent.postMessage(e.data, '*');`, RUNNER],
  '/sw.js': ['text/javascript', `
    const ALL = ['/', '/page.js', '/runner.html', '/runner.js'];
    addEventListener('install', (e) => e.waitUntil(caches.open('one').then((c) => c.addAll(ALL)).then(() => skipWaiting())));
    addEventListener('activate', (e) => e.waitUntil(clients.claim()));
    addEventListener('fetch', (e) => e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));`, "default-src 'none'; connect-src 'self'"],
};
const hits = [];
const server = http.createServer((q, s) => { const p = q.url.split('?')[0]; hits.push(p); const f = FILES[p]; if (!f) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': f[0], 'content-security-policy': f[2], 'cache-control': p.startsWith('/runner') && process.argv[2] === 'cached' ? 'public, max-age=31536000, immutable' : 'no-cache' }); s.end(f[1]); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(); const page = await (await browser.newContext()).newPage();
await page.goto(base); await page.evaluate(() => window.ready.then(() => 1));
hits.length = 0; console.log('online: ', await page.evaluate(() => run()), '| requests to the server:', hits.join(' ') || 'none');
server.closeAllConnections(); server.close();
await page.reload(); console.log('offline: page reloads, controlled:', await page.evaluate(() => !!navigator.serviceWorker.controller));
console.log('offline:', await page.evaluate(() => run()));
await browser.close();
