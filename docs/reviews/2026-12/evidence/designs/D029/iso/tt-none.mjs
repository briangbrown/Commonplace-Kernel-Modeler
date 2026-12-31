// May a page make the runner's frame when Trusted Types are required and no policy is allowed?   Run: NODE_OPTIONS= node tt-none.mjs
import http from 'node:http'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const POLICY = "default-src 'none'; script-src 'self'; worker-src 'self' blob:; require-trusted-types-for 'script'; trusted-types 'none'";
const JS = `const t = (f) => { try { return 'allowed: ' + f(); } catch (e) { return e.name; } };
window.out = { policy: t(() => trustedTypes.createPolicy('plumbline-runner', { createHTML: (s) => s })), srcdoc: t(() => { const f = document.createElement('iframe'); f.srcdoc = '<p>x'; return 'set'; }), worker: t(() => { new Worker('w.js'); return 'made'; }), src: t(() => { const f = document.createElement('iframe'); f.src = 'runner.html'; return 'set'; }) };`;
const s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': q.url === '/p.js' ? 'text/javascript' : 'text/html', 'content-security-policy': POLICY }); r.end(q.url === '/p.js' ? JS : '<!doctype html><script src="p.js"></script>'); });
await new Promise((r) => s.listen(0, '127.0.0.1', r)); const b = await chromium.launch(); const p = await b.newPage(); await p.goto(`http://127.0.0.1:${s.address().port}/`); console.log(JSON.stringify(await p.evaluate(() => window.out))); await b.close(); s.close();
