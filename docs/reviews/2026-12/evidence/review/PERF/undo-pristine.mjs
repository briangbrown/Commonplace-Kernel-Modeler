// The same undo/redo sequences as undo-detail.mjs, but in the app AS COMMITTED (totals only).
//   node undo-pristine.mjs <doc e.g. root-200> [seq]
// seq "deep" (default): 8 pushes, 8 undos, 8 redos, then 6 x (undo, redo).  seq "single": 1 push, then 6 x (undo, redo).
import fs from 'node:fs';
import { open, saveJSON } from './lib.mjs';
const name = process.argv[2] || 'root-200', seq = process.argv[3] || 'deep';
const s = await open({ query: '?empty', instrument: false });
const { page } = s; page.setDefaultTimeout(0);
await page.evaluate((t) => plumbline.openText(t), fs.readFileSync(new URL(`./out/doc-${name}.json`, import.meta.url), 'utf8'));
const r = await page.evaluate(async (seq) => {
    const q = plumbline.doc.root.q, f = q.faceIds().find((id) => { const n = q.face(id)?.normal; return n && n[2] > 0.9; });
    const rows = [], rec = async (kind, fn) => { const t = performance.now(); await fn(); rows.push([kind, +(performance.now() - t).toFixed(1)]); };
    const nPush = seq === 'single' ? 1 : 8;
    for (let i = 0; i < nPush; i++) await rec('push', () => plumbline.ops.push(f, 0.1));
    if (seq !== 'single') { for (let i = 0; i < 8; i++) await rec('undo', () => plumbline.undo()); for (let i = 0; i < 8; i++) await rec('redo', () => plumbline.redo()); }
    for (let i = 0; i < 6; i++) { await rec('undo-alt', () => plumbline.undo()); await rec('redo-alt', () => plumbline.redo()); }
    return rows;
}, seq);
console.log(`as committed, ${name}, ${seq}`);
for (const kind of ['push', 'undo', 'redo', 'undo-alt', 'redo-alt']) { const rows = r.filter((x) => x[0] === kind); if (rows.length) console.log(kind.padEnd(9), rows.map((x) => x[1]).join(' ')); }
saveJSON(`undo-pristine-${name}-${seq}.json`, r);
await s.close();
