// D008's policy with a script's sealed frame made in two ways, online and offline.   Run: NODE_OPTIONS= node d008.mjs
import http from 'node:http'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const FRAME_JS = `addEventListener('message', (e) => { const url = URL.createObjectURL(new Blob([e.data], { type: 'text/javascript' })); const t = self.trustedTypes ? trustedTypes.createPolicy('plumbline', { createScriptURL: () => url }) : null; new Worker(t ? t.createScriptURL('') : url).onmessage = (m) => parent.postMessage(m.data, '*'); }); parent.postMessage('ready', '*');`;
const HASH = 'sha256-' + crypto.createHash('sha256').update(FRAME_JS).digest('base64');
const D008 = (script, frame, worker) => `default-src 'none'; script-src 'self'${script}; style-src 'self'; connect-src 'self'; object-src 'none'; frame-src ${frame};${worker} base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types plumbline`;
const HTML = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '${HASH}' blob:; worker-src blob:"><script>${FRAME_JS}</script>`;
const COMMON = { 'cross-origin-opener-policy': 'same-origin', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cache-control': 'no-cache' };
for (const [way, policy] of [['served as a file', D008('', "'self'", '')], ['built from held text', D008(` '${HASH}'`, "'none'", " worker-src 'self' blob:;")], ['built from held text, D008 policy unchanged', D008('', "'none'", '')]]) {
  const FILE = way === 'served as a file';
  const page = `const HTML = ${JSON.stringify(HTML)}; const tt = trustedTypes.createPolicy('plumbline', { createHTML: () => HTML, createScriptURL: () => 'sw.js' });
    window.ready = navigator.serviceWorker.register(tt.createScriptURL('')).then(() => navigator.serviceWorker.ready).then(() => navigator.serviceWorker.controller || new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r)));
    window.run = () => new Promise((resolve) => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.hidden = true; ${FILE ? "f.src = 'frame.html'" : "f.srcdoc = tt.createHTML('')"};
      const t = setTimeout(() => { f.remove(); resolve('did not run'); }, 2500);
      addEventListener('message', function hear(e) { if (e.source !== f.contentWindow) return; if (e.data === 'ready') { f.contentWindow.postMessage('postMessage(6 * 7)', '*'); return; } clearTimeout(t); removeEventListener('message', hear); f.remove(); resolve('ran, answer ' + e.data); }); document.body.append(f); });`;
  const files = { '/': ['text/html', '<!doctype html><title>p</title><body><script src="page.js"></script>', { ...COMMON, 'content-security-policy': policy }], '/page.js': ['text/javascript', page, COMMON],
    '/frame.html': ['text/html', HTML, { 'content-security-policy': `sandbox allow-scripts; default-src 'none'; script-src '${HASH}' blob:; worker-src blob:; frame-ancestors 'self'`, 'cache-control': 'no-cache' }],
    '/sw.js': ['text/javascript', `addEventListener('install', (e) => e.waitUntil(caches.open('one').then((c) => c.addAll(['/', '/page.js', '/frame.html'])).then(() => skipWaiting()))); addEventListener('activate', (e) => e.waitUntil(clients.claim())); addEventListener('fetch', (e) => e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))));`, COMMON] };
  const s = http.createServer((q, r) => { const f = files[q.url.split('?')[0]]; if (!f) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f[0], ...f[2] }); r.end(f[1]); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); const b = await chromium.launch(); const p = await b.newPage(); await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.evaluate(() => window.ready.then(() => 1));
  const online = await p.evaluate(() => run()); s.closeAllConnections(); s.close(); await p.reload(); const held = await p.evaluate(() => !!navigator.serviceWorker.controller);
  console.log(way.padEnd(46), '| online:', online, '| offline (page loads: ' + held + '):', await p.evaluate(() => run())); await b.close();
}
