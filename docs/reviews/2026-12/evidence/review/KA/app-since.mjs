// In-app: does a Plumbline file carry the kernel's `since` record (lineage and an edit list) after a reopen and some edits?
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const out = await page.evaluate(async () => {
    const { ops, doc, K, serialize, openText, THREE } = plumbline, F = 0.3048, V = (x, y, z) => new THREE.Vector3(x * F, y * F, z * F);
    const res = {};
    await ops.rectangle([V(0, 0, 0), V(10, 0, 0), V(10, 8, 0), V(0, 8, 0)]);
    let face = doc.root.q.faceIds()[0];
    await ops.push(face, 3 * F);
    let text = JSON.stringify(serialize());
    res.fresh = { bytes: text.length, since: !!JSON.parse(text).root.mesh.since };
    await openText(text); await plumbline.idle();
    const top = () => doc.root.q.faceIds().find((f) => (doc.root.q.face(f).normal?.[2] ?? 0) > 0.5);
    for (let i = 0; i < 20; i++) await ops.push(top(), 0.1 * F);
    text = JSON.stringify(serialize());
    const d = JSON.parse(text).root.mesh;
    res.afterReopenAnd20 = { bytes: text.length, since: !!d.since, sinceBytes: d.since ? JSON.stringify(d.since).length : 0, edits: d.since?.edits?.length, firstEdit: JSON.stringify(d.since?.edits?.[0])?.slice(0, 150) };
    res.autosaveBytes = (localStorage.getItem('plumbline.autosave.v1') || '').length;
    return res;
});
console.log(JSON.stringify(out, null, 1));
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await close();
