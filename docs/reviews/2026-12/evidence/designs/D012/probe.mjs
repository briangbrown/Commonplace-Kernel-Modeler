// D012 probe, step 2: what Chromium's storage features give a document library. Run: node probe.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const root = new URL('./site/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((q, s) => { const f = path.join(root, new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': TYPES[path.extname(f)] }); fs.createReadStream(f).pipe(s); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(); const ctx = await browser.newContext();
const a = await ctx.newPage(); a.on('pageerror', (e) => console.error('pageerror', e.message)); await a.goto(base); await a.waitForFunction(() => window.probe);
const out = await a.evaluate(() => window.probe());
out.version = browser.version();
// One writer per document: a second page cannot take a held lock, and gets it when the first page closes.
const b = await ctx.newPage(); await b.goto(base); await b.waitForFunction(() => window.tryLock);
const c = await ctx.newPage(); await c.goto(base); await c.waitForFunction(() => window.tryLock);
await b.evaluate(() => window.hold('plumbline:document:x'));
out.locks = { secondPageWhileHeld: await c.evaluate(() => window.tryLock('plumbline:document:x')) };
const waiting = c.evaluate(() => window.waitLock('plumbline:document:x'));
await b.close(); out.locks.msUntilFreeAfterClose = Math.round(await waiting);
// A write started as the page goes away.
for (const [key, how] of [['nav', async (p) => p.goto('about:blank')], ['close', async (p) => p.close()], ['closeUnload', async (p) => p.close({ runBeforeUnload: true })]]) {
    const p = await ctx.newPage(); await p.goto(base); await p.waitForFunction(() => window.armClose); await p.evaluate((k) => window.armClose(k), key);
    await how(p); await new Promise((r) => setTimeout(r, 800));
    out['leave_' + key] = await a.evaluate((k) => window.readClose(k), key);
    if (!p.isClosed()) await p.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close(); server.close();
