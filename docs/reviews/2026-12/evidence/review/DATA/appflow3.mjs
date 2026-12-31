// Browser check 4: three more ways the single autosave slot is overwritten.
// Run: node appflow3.mjs
import { open } from './browser.mjs';
const KEY = 'plumbline.autosave.v1';
const { page, base, close } = await open({ query: '?empty' });
const ready = () => page.evaluate(() => window.plumbline.ready);
const status = () => page.evaluate(() => document.querySelector('#status').textContent);
const stored = () => page.evaluate((k) => { const s = localStorage.getItem(k); if (s === null) return 'nothing'; try { const d = JSON.parse(s); return `faces ${d.root.mesh.mesh.faces.length}, groups ${d.insts.length}, ${s.length} chars`; } catch { return `unparseable text of ${s.length} chars`; } }, KEY);
const box = () => page.evaluate(async () => {
    const V = plumbline.THREE.Vector3;
    await plumbline.ops.rectangle([new V(0, 0, 0), new V(4, 0, 0), new V(4, 3, 0), new V(0, 3, 0)]);
    await plumbline.ops.push(plumbline.doc.root.q.faceIds()[0], 2.5);
    plumbline.autosaveNow();
});
// the origin's storage as seen from a page that runs none of the app's code
const peek = async () => { await page.goto(base.replace('index.html', 'peek.html')); return stored(); };
await page.route('**/peek.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>peek</title>' }));

// --- 1. a link with ?empty or ?sample, visited and left without touching anything
await box();
console.log('1. the user\'s model is stored:', await peek());
await page.goto(base + '?empty'); await ready();
console.log('1. visited ...?empty; status', JSON.stringify(await status()), '| stored while the page is open:', await stored());
console.log('1. after leaving that page without an edit, stored:', await peek());
await page.goto(base + '?empty'); await ready(); await box();
await page.goto(base + '?sample'); await ready();
console.log('1. the same with ...?sample; after leaving, stored:', await peek());

// --- 2. an autosave the app cannot read
await page.goto(base + '?empty'); await ready(); await box();
await peek();
await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.root.mesh.formatVersion = '2099-01-01'; localStorage.setItem(k, JSON.stringify(d)); }, KEY);   // as a newer build would leave it
console.log('\n2. stored by "a newer build":', await stored());
const warns = [];
page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text().slice(0, 150)); });
await page.goto(base); await ready();
console.log('2. this build opens: status', JSON.stringify(await status()), '| groups on screen', await page.evaluate(() => plumbline.doc.insts.length), '| console', JSON.stringify(warns));
console.log('2. after leaving, stored:', await peek());

// --- 3. New, then a reload
await page.goto(base + '?empty'); await ready(); await box();
await page.evaluate(async () => { document.querySelector('[data-cmd="new"]').click(); await plumbline.idle(); await new Promise((r) => setTimeout(r, 500)); });
console.log('\n3. after New: status', JSON.stringify(await status()), '| undo steps', await page.evaluate(() => plumbline.history.undo.length), '| stored', await stored());
await page.goto(base); await ready();
console.log('3. after a reload: status', JSON.stringify(await status()), '| faces', await page.evaluate(() => plumbline.doc.root.q.counts().faceCount), '| undo steps', await page.evaluate(() => plumbline.history.undo.length));
await close();
