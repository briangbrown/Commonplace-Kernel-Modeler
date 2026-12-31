// B9: one autosave slot (localStorage 'plumbline.autosave.v1', app.js:2599) written on every commit and on
// pagehide/beforeunload/visibilitychange (app.js:2607-2609) whatever document is open.
//  (a) work saved by a normal session, then a visit to ?empty (or ?sample) with no edit, then leaving the page;
//  (b) two tabs of the app open on the same origin;
//  (c) an autosave the app cannot read, then one edit.
import { open, ft } from './ui.mjs';
const KEY = 'plumbline.autosave.v1';
const u = await open({ query: '' });                     // no parameter: autosave, else the sample
const { page, ctx, base } = u;
const saved = (p = page) => p.evaluate((k) => { const t = localStorage.getItem(k); if (!t) return null; const d = JSON.parse(t); return { chars: t.length, groups: d.insts.length, rootFaces: d.root.mesh?.mesh?.faces?.length ?? null }; }, KEY);
const stats = (p = page) => p.evaluate(() => ({ groups: plumbline.doc.insts.length, faces: plumbline.doc.root.q.counts().faceCount, status: document.querySelector('#status').textContent }));

// the user's work: the sample plus one more rectangle, autosaved
await u.key('r'); await u.click(ft(20, 0, 0)); await u.hover(ft(22, 2, 0)); await u.type("3',3'");
await page.waitForTimeout(500);
const work = await saved();
console.log('the user\'s work as autosaved:            ', JSON.stringify(work), JSON.stringify(await stats()));

// (a) follow a link to ?empty, change nothing, leave
await page.goto(base + '?empty'); await page.evaluate(() => plumbline.ready);
const beforeLeave = await saved();
await page.goto('about:blank');                           // leaving the page fires pagehide
const p2 = await ctx.newPage(); await p2.goto(base); await p2.evaluate(() => plumbline.ready);
console.log('(a) after opening ?empty (no edit) and leaving:', 'slot while ?empty was open', JSON.stringify(beforeLeave), '-> slot after leaving', JSON.stringify(await saved(p2)), '| a normal reload now shows', JSON.stringify(await stats(p2)));
await p2.close();

// (b) two tabs: tab A holds work, tab B is opened on the same model and gets one edit; then tab A is reloaded
await page.goto(base + '?sample'); await page.evaluate(() => plumbline.ready);
await page.evaluate(async () => { const { ops, THREE } = plumbline; const V = (x, y) => new THREE.Vector3(x, y, 0); for (let i = 0; i < 5; i++) await ops.rectangle([V(10 + i, 0), V(10.5 + i, 0), V(10.5 + i, 0.5), V(10 + i, 0.5)]); });
await page.waitForTimeout(500);
const tabA = await stats(); const slotA = await saved();
const b = await ctx.newPage(); await b.goto(base + '?empty'); await b.evaluate(() => plumbline.ready);
await b.evaluate(async () => { const { ops, THREE } = plumbline; const V = (x, y) => new THREE.Vector3(x, y, 0); await ops.rectangle([V(0, 0), V(1, 0), V(1, 1), V(0, 1)]); });
await b.waitForTimeout(500);
const slotAfterB = await saved(b);
await page.goto('about:blank'); await page.goto(base); await page.evaluate(() => plumbline.ready);   // tab A leaves, then reloads
console.log('(b) tab A had', JSON.stringify(tabA), 'slot', JSON.stringify(slotA), '| after one edit in tab B the slot is', JSON.stringify(slotAfterB), '| tab A after leaving and reloading shows', JSON.stringify(await stats()));
await b.close();

// (c) an autosave the app cannot read
const good = await page.evaluate((k) => localStorage.getItem(k), KEY);
await page.evaluate(([k, t]) => { const d = JSON.parse(t); d.root.mesh.formatVersion = 999; localStorage.setItem(k, JSON.stringify(d)); }, [KEY, good]);
const unreadable = await saved();
const warnings = []; page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text().slice(0, 90)); });
await page.goto(base); await page.evaluate(() => plumbline.ready);
const shown = await stats();
await page.evaluate(async () => { const { ops, THREE } = plumbline; const V = (x, y) => new THREE.Vector3(x, y, 0); await ops.rectangle([V(30, 0), V(31, 0), V(31, 1), V(30, 1)]); });
await page.waitForTimeout(500);
console.log('(c) slot holds an unreadable file', JSON.stringify(unreadable), '-> the app shows', JSON.stringify(shown), 'console warnings:', JSON.stringify(warnings), '-> after one edit the slot holds', JSON.stringify(await saved()));
console.log('page errors:', u.errors);
await u.close();
