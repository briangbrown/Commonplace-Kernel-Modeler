// Does opening ?sample, or starting after a too-large autosave, replace the user's autosave without any edit? App AS COMMITTED.
// Also: what an unedited visit to ?empty does. Each case: make a 3-group model, let it autosave, visit the URL, leave, reopen plain.
import { open, saveJSON } from './lib.mjs';
const out = {};
for (const q of ['?empty', '?sample']) for (let rep = 0; rep < 2; rep++) {
    const s = await open({ query: '?empty', instrument: false }); const { page } = s;
    await page.evaluate(async () => { const V = plumbline.THREE.Vector3; for (let i = 0; i < 3; i++) { const x = i * 3; const r = await plumbline.ops.rectangle([new V(x, 0, 0), new V(x + 1, 0, 0), new V(x + 1, 1, 0), new V(x, 1, 0)]); await plumbline.ops.push(r.faces[0], 1); } });
    await page.waitForTimeout(700);
    const state = () => page.evaluate(() => { const t = localStorage.getItem('plumbline.autosave.v1'); const d = t && JSON.parse(t); return { rootFaces: d?.root.mesh.mesh.faces.length ?? null, groups: d?.insts.length ?? null, chars: t?.length ?? 0 }; });
    const before = await state();
    await page.goto(s.origin + '/index.html' + q); await page.evaluate(() => plumbline.ready); await page.waitForTimeout(700);
    const during = await state();                                  // no edit was made on this page
    await page.goto(s.base); await page.evaluate(() => plumbline.ready);
    const after = await state();
    const shown = await page.evaluate(() => ({ faces: plumbline.doc.root.q.counts().faceCount, groups: plumbline.doc.insts.length, status: document.querySelector('#status').textContent }));
    (out[q] ??= []).push({ before, during, after, shown }); console.log(q, JSON.stringify({ before, during, after, shown }));
    await s.close();
}
saveJSON('autosave-overwrite.json', out);
