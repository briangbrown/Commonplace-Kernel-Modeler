// Browser check 6: paint across Union and Explode in the running app. Run: node appflow5.mjs
import { open } from './browser.mjs';
const { page, close } = await open({ query: '?empty' });
const out = await page.evaluate(async () => {
    const { ops, doc, selection, defOf, THREE } = plumbline, V = THREE.Vector3;
    const boxGroup = async (x, color) => {
        await ops.rectangle([new V(x, 0, 0), new V(x + 2, 0, 0), new V(x + 2, 2, 0), new V(x, 2, 0)]);
        await ops.push(doc.root.q.faceIds()[0], 2);
        selection.faces.clear(); selection.edges.clear(); selection.insts.clear();
        for (const f of doc.root.q.faceIds()) selection.faces.add(f);
        const g = await ops.makeGroup();
        await ops.paint([], color, [g.inst]);
        return g.inst;
    };
    const tally = (part) => { const t = {}; for (const f of part.q.faceIds()) { const c = part.colors.get(f) || 'unpainted'; t[c] = (t[c] || 0) + 1; } return t; };
    const a = await boxGroup(0, '#a8482e'), b = await boxGroup(1, '#4f7a8a');
    const before = { a: tally(defOf(a).part), b: tally(defOf(b).part) };
    await ops.boolean('unite', a, b);
    const union = { status: document.querySelector('#status').textContent, faces: defOf(a).part.q.counts().faceCount, colors: tally(defOf(a).part) };
    // explode a painted group into a model that already holds a solid
    await ops.rectangle([new V(10, 0, 0), new V(12, 0, 0), new V(12, 2, 0), new V(10, 2, 0)]);
    await ops.push(doc.root.q.faceIds()[0], 2);
    const rootBefore = tally(doc.root);
    await ops.explode(a);
    const explode = { status: document.querySelector('#status').textContent, groups: doc.insts.length, rootFaces: doc.root.q.counts().faceCount, rootBefore, rootAfter: tally(doc.root) };
    return { before, union, explode };
});
console.log(JSON.stringify(out, null, 1));
await close();
