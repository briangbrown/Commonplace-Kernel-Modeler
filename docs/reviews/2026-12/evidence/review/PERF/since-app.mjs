// In the app as committed: does the autosaved document grow with the number of edits made after a restore?
// Sample building; each "session" = reload (restores the autosave) + 100 push/pull edits of one wall-top face (+0.1 m, -0.1 m ...).
import { open, saveJSON, sleep, gzipSize } from './lib.mjs';
const s = await open({ query: '?sample', instrument: false });
const { page } = s; page.setDefaultTimeout(0);
const size = async () => { const t = await page.evaluate(() => JSON.stringify(plumbline.serialize())); const d = JSON.parse(t);
    return { chars: t.length, gzip: gzipSize(t), rootMesh: JSON.stringify(d.root.mesh.mesh).length, rootSince: d.root.mesh.since ? JSON.stringify(d.root.mesh.since).length : 0, rootEdits: d.root.mesh.since?.edits?.length ?? 0, faces: d.root.mesh.mesh.faces.length }; };
const rows = [];
rows.push({ step: 'sample, built in this session (never loaded)', ...(await size()) });
await page.evaluate(() => plumbline.autosaveNow());
for (let session = 1; session <= 3; session++) {
    await page.goto(s.base); await page.evaluate(() => window.plumbline.ready);
    rows.push({ step: `session ${session}: restored from autosave`, ...(await size()), status: await page.evaluate(() => document.querySelector('#status').textContent) });
    const ms = await page.evaluate(async () => {
        const q = plumbline.doc.root.q; const f = q.faceIds().find((id) => { const n = q.face(id)?.normal; return n && n[2] > 0.9; });
        const t = performance.now();
        for (let i = 0; i < 100; i++) { const r = await plumbline.ops.push(f, i % 2 ? -0.1 : 0.1); if (!r) throw new Error('push refused: ' + document.querySelector('#status').textContent); }
        return (performance.now() - t) / 100;
    });
    rows.push({ step: `session ${session}: after 100 push/pull edits`, ...(await size()), msPerEdit: +ms.toFixed(1) });
    await page.evaluate(() => plumbline.autosaveNow());
}
console.table(rows);
saveJSON('since-app.json', rows);
await s.close();
