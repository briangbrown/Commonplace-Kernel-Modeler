// What do undo steps cost in memory over a long session? The app keeps 48 transactions (app.js:145, 199-208);
// each kernel model keeps up to 400 history steps (app.js:74). 500 push/pull edits of one face on a root model of N boxes,
// sampling the JS heap and ArrayBuffer bytes (after forced GC) every 50 edits.
//   node undo-growth.mjs <N>
import fs from 'node:fs';
import { open, saveJSON, sleep } from './lib.mjs';
const N = +(process.argv[2] || 50);
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const s = await open({ query: '?empty', instrument: true });
const { page, cdp } = s; page.setDefaultTimeout(0);
await page.evaluate(helpers);
const file = new URL(`./out/doc-root-${N}.json`, import.meta.url);
if (fs.existsSync(file)) await page.evaluate((t) => plumbline.openText(t), fs.readFileSync(file, 'utf8')); else await page.evaluate((n) => __h.build('root', n), N);
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await sleep(50); await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return h; };
const rows = []; let prev = null;
for (let done = 0; done <= 500; done += 50) {
    if (done) await page.evaluate(async () => { const f = __h.topFace(plumbline.doc.root); for (let i = 0; i < 50; i++) await plumbline.ops.push(f, i % 2 ? -0.1 : 0.1); });
    const h = await heap();
    const st = await page.evaluate(() => { const t = JSON.stringify(plumbline.serialize()); return { undo: plumbline.history.undo.length, saved: t.length }; });
    const row = { edits: done, appUndoSteps: st.undo, jsHeap_MB: +(h.usedSize / 1e6).toFixed(2), arrayBuffers_MB: +(h.backingStorageSize / 1e6).toFixed(2), savedChars: st.saved, heapPerEdit_kB: prev ? +((h.usedSize - prev.usedSize) / 50 / 1e3).toFixed(1) : null };
    rows.push(row); prev = h;
}
console.table(rows);
saveJSON(`undo-growth-${N}.json`, rows);
await s.close();
