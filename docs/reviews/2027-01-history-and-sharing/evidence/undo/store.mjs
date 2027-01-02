// unset NODE_OPTIONS; node store.mjs tabs|crash|full|newer -- the store of store-page.js under the cases that the two helpers left out. Headless Chromium. crash needs Linux.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright'), HERE = import.meta.dirname, what = process.argv[2];
const server = http.createServer((q, s) => { const js = q.url.endsWith('.js'); s.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }); s.end(js ? fs.readFileSync(path.join(HERE, 'store-page.js')) : '<!doctype html><script src="/store-page.js"></script>'); });
await new Promise((r) => server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', r)); const at = `http://127.0.0.1:${server.address().port}/`;
const dirs = [], dir = () => { const d = path.join(HERE, '../app', `profile-${process.pid}-${dirs.length}`); fs.mkdirSync(d, { recursive: true }); dirs.push(d); return d; };
try {
  if (what === 'tabs') {
    const c = await chromium.launchPersistentContext(dir()), a = await c.newPage(), b = await c.newPage(); await a.goto(at); await b.goto(at);
    for (const guard of [false, true]) { const doc = `guard-${guard}`, run = (p, who) => p.evaluate(async ({ doc, who, guard }) => { const { open, append } = window.H, db = await open('h'); let tip = null, n0 = 0, kept = 0, refused = 0; for (let i = 0; i < 200; i++) { const after = `${who}${i}`, r = await append(db, doc, tip, { after, n0, data: new Uint8Array(1300) }, { guard, durability: 'relaxed' }); if (r.ok) { kept++; tip = after; n0 = r.n; } else { refused++; tip = r.tip; } } return { kept, refused }; }, { doc, who, guard });
      const r = await Promise.all([run(a, 'a'), run(b, 'b')]); console.log(guard ? 'head checked in the same transaction' : 'no check', JSON.stringify(r), 'afterwards', JSON.stringify(await a.evaluate(async (doc) => { const db = await window.H.open('h'); return window.H.check(db, doc); }, doc))); }
    const lock = (p, ms) => p.evaluate((ms) => new Promise((ok) => navigator.locks.request('doc', { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise((r) => setTimeout(r, ms)) : null; })), ms); console.log('Web Lock: first tab', await lock(a, 1e6), 'second tab', await lock(b, 1)); await a.close(); await new Promise((r) => setTimeout(r, 300)); console.log('after the first tab is closed, second tab', await lock(b, 1)); await c.close();
  }
  if (what === 'crash') {
    const T = { rounds: 0, whole: 0, lostAfterAnswer: 0, worstLoss: 0 }; for (const durability of ['strict', 'relaxed']) { const t = { ...T }; for (let i = 0; i < 12; i++) { const d = dir(), c = await chromium.launchPersistentContext(d, { args: ['--disable-gpu'] }), p = await c.newPage(); let told = 0; await p.exposeFunction('told', (n) => { told = n; }); await p.goto(at);
      p.evaluate(async (durability) => { const { open, append, noise } = window.H, db = await open('h'); let tip = null; for (let i = 1; ; i++) { const r = await append(db, 'd', tip, { after: `s${i}`, data: noise(i % 20 === 0 ? 110000 : 1300) }, { durability }); if (!r.ok) throw Error(r.code); tip = `s${i}`; await window.told(r.n); } }, durability).catch(() => {});
      await new Promise((r) => setTimeout(r, 500 + i * 130));
      // kill only this browser: the processes whose command line names this profile
      for (const pid of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) { try { if (fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(d)) process.kill(Number(pid), 'SIGKILL'); } catch {} }
      const last = told; await c.close().catch(() => {}); for (const f of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) fs.rmSync(path.join(d, f), { force: true });
      const c2 = await chromium.launchPersistentContext(d, { args: ['--disable-gpu'] }), p2 = await c2.newPage(); await p2.goto(at); const r = await p2.evaluate(async () => window.H.check(await window.H.open('h'), 'd')); await c2.close(); t.rounds++; if (r.whole) t.whole++; const loss = last - r.head; if (loss > 0) { t.lostAfterAnswer++; t.worstLoss = Math.max(t.worstLoss, loss); } } console.log(durability, JSON.stringify(t)); }
  }
  if (what === 'full') {
    const c = await chromium.launchPersistentContext(dir()), p = await c.newPage(); await p.goto(at); const cdp = await c.newCDPSession(p); await cdp.send('Storage.overrideQuotaForOrigin', { origin: at.slice(0, -1), quotaSize: 6e6 });
    console.log(JSON.stringify(await p.evaluate(async () => { const { open, append, check, noise, ask, done } = window.H, db = await open('h'); let tip = null, n = 0, error = null; while (!error && n < 20000) { try { const r = await append(db, 'd', tip, { after: `s${n + 1}`, data: noise(20000) }); tip = `s${++n}`; } catch (e) { error = `${e.name}: ${e.message}`.slice(0, 90); } }
      const out = { stepsUntilFull: n, error, afterwards: await check(db, 'd'), usage: (await navigator.storage.estimate()).usage }; // then room is made: the oldest tenth goes, and the step is tried again
      for (const part of [0.1, 0.3, 0.6]) { let t; try { t = db.transaction('steps', 'readwrite'); const e = done(t); e.catch(() => {}); t.objectStore('steps').delete(IDBKeyRange.bound(['d', 0], ['d', Math.floor(n * part)])); await e; out[`delete ${part}`] = 'done'; } catch (e) { out[`delete ${part}`] = e.name; }
        for (const wait of [0, 1000, 5000]) { await new Promise((r) => setTimeout(r, wait)); try { const r = await append(db, 'd', tip, { after: `s${n + 1}`, data: noise(20000) }); tip = `s${++n}`; out[`try after delete ${part}, ${wait} ms`] = r.ok; break; } catch (e) { out[`try after delete ${part}, ${wait} ms`] = e.name; } } if (Object.values(out).at(-1) === true) break; } return out; })), null, 1); await c.close();
  }
  if (what === 'newer') {
    const c = await chromium.launchPersistentContext(dir()), a = await c.newPage(), b = await c.newPage(); await a.goto(at); await b.goto(at);
    console.log(JSON.stringify(await a.evaluate(async () => { const db = await window.H.open('h', 1); await window.H.append(db, 'd', null, { after: 's1', data: new Uint8Array(10) }); window.old = db; return 'the older release writes'; })));
    console.log('the newer release opens while the older is open:', await b.evaluate(() => Promise.race([window.H.open('h', 2).then(() => 'opened', (e) => e.message), new Promise((r) => setTimeout(r, 1500, 'waits'))])));
    await a.evaluate(() => window.old.close()); await new Promise((r) => setTimeout(r, 200)); console.log('once the older has closed:', await b.evaluate(() => window.H.open('h', 2).then(async (db) => `opened, ${JSON.stringify(await window.H.check(db, 'd'))}`, (e) => e.message))); console.log('the older release opens it again:', await a.evaluate(() => window.H.open('h', 1).then(() => 'opened', (e) => `${e.name}: ${e.message}`))); await c.close();
  }
} finally { server.close(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); }
