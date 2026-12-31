// B5b: one scaling data point for the full display rebuild that follows every commit.
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const out = await page.evaluate(async () => {
    const { doc, ops, defOf, K, THREE, selection } = plumbline, res = [];
    const med = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const time = (fn, n = 9) => { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); fn(); xs.push(performance.now() - t); } return +med(xs).toFixed(1); };
    const timeAsync = async (fn, n = 5) => { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); xs.push(performance.now() - t); } return +med(xs).toFixed(1); };
    const describe = () => { const parts = new Set([doc.root, ...doc.insts.map((i) => defOf(i).part)]); let faces = 0, tris = 0; for (const p of parts) { faces += p.q.counts().faceCount; tris += p.geo.count / 3; } return { instances: doc.insts.length, parts: parts.size, faces, triangles: tris }; };
    // one cylinder, grouped
    const c = await ops.circle(new THREE.Vector3(0, 0, 0), 0.5, new THREE.Vector3(0, 0, 1));
    await ops.push(c.faces[0], doc.root.q.face(c.faces[0]).normal[2] > 0 ? 3 : -3);
    for (const f of doc.root.q.faceIds()) selection.faces.add(f);
    const g = await ops.makeGroup();
    const measure = async (label) => {
        const f0 = defOf(doc.insts[0]).part.q.faceIds()[0];
        plumbline.state.editInst = null;
        res.push({ label, ...describe(), syncViewMs: time(() => plumbline.syncView()), paintOneFacePlusUndoMs: await timeAsync(async () => { await ops.paint([], '#4f7a8a', [doc.insts[0]]); await plumbline.undo(); }) });
    };
    await measure('1 cylinder group');
    for (const n of [50, 200, 400]) {
        const have = doc.insts.length;
        await ops.arrayCopies('Copy array', [{ defId: g.inst.defId, matrix: g.inst.matrix.clone() }], [], n - have, (k) => new THREE.Matrix4().makeTranslation(1.5 * ((have + k) % 20), 1.5 * Math.floor((have + k) / 20), 0));
        await measure(`${n} instances of one definition`);
    }
    const t = performance.now();
    for (const inst of doc.insts.slice(1)) await ops.makeUnique(inst);
    res.push({ label: 'time to make 399 unique (399 transactions, each followed by a full rebuild)', ms: +(performance.now() - t).toFixed(0) });
    await measure('400 unique definitions');
    return res;
});
for (const r of out) console.log(JSON.stringify(r));
console.log('page errors:', errors);
await close();
