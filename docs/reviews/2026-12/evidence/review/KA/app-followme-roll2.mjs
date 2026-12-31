// One light browser check: does Plumbline's Follow Me keep a NON-square profile where it was drawn?
// Same pattern as tests/acceptance.mjs scenario 10 (ops.line for the path, K.draw.line for the profile, ops.followMe).
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const cases = [
    // [label, path points (ft), profile points (ft), expected bounds (ft) if the profile stays where drawn]
    ['path along +X then +Y; profile 0.5 wide (y) x 1.0 tall (z) in YZ', [[0, 0, 0], [10, 0, 0], [10, 6, 0]], [[0, -0.25, 0], [0, 0.25, 0], [0, 0.25, 1], [0, -0.25, 1]], [0, -0.25, 0, 10.25, 6, 1]],
    ['path along +Y then +X; profile 0.5 wide (x) x 1.0 tall (z) in XZ', [[0, 0, 0], [0, 10, 0], [6, 10, 0]], [[-0.25, 0, 0], [0.25, 0, 0], [0.25, 0, 1], [-0.25, 0, 1]], [-0.25, 0, 0, 6, 10.25, 1]],
    ['same, profile outline started at another corner', [[0, 0, 0], [0, 10, 0], [6, 10, 0]], [[0.25, 0, 1], [-0.25, 0, 1], [-0.25, 0, 0], [0.25, 0, 0]], [-0.25, 0, 0, 6, 10.25, 1]],
    ['straight path along +Y; profile 0.5 x 1.0 in XZ', [[0, 0, 0], [0, 10, 0]], [[-0.25, 0, 0], [0.25, 0, 0], [0.25, 0, 1], [-0.25, 0, 1]], [-0.25, 0, 0, 0.25, 10, 1]],
    ['straight path along +X; profile 0.5 x 1.0 in YZ, other start', [[0, 0, 0], [10, 0, 0]], [[0, 0.25, 0], [0, 0.25, 1], [0, -0.25, 1], [0, -0.25, 0]], [0, -0.25, 0, 10, 0.25, 1]],
    ['vertical path +Z; profile 0.5 (x) x 1.0 (y) in XY', [[0, 0, 0], [0, 0, 8]], [[-0.25, 0, 0], [0.25, 0, 0], [0.25, 1, 0], [-0.25, 1, 0]], [-0.25, 0, 0, 0.25, 1, 8]],
];
for (const [label, path, prof, want] of cases) {
    await page.evaluate(() => plumbline.ops.replaceDocument('New', { root: new (plumbline.doc.root.constructor)(), defs: new Map(), insts: [] }));
    const got = await page.evaluate(async ({ path, prof }) => {
        const { doc, ops, K, defOf } = plumbline, F = 0.3048, m = doc.root.model;
        const p = await ops.line(path.map((q) => new plumbline.THREE.Vector3(...q.map((c) => c * F))));
        const f = await K.draw.line(m, { points: prof.map((q) => q.map((c) => c * F)), closed: true });
        plumbline.syncView();
        const res = await ops.followMe(p.halfEdgeIds, f.created.faces[0]);
        if (!res) return { status: document.querySelector('#status').textContent };
        const part = defOf(res.inst).part, q = part.q;
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const v of q.vertexIds()) q.position(v).forEach((c, i) => { mn[i] = Math.min(mn[i], c / F); mx[i] = Math.max(mx[i], c / F); });
        const E = res.inst.matrix.elements, W = (p) => [0, 1, 2].map((i) => E[i] * p[0] + E[4 + i] * p[1] + E[8 + i] * p[2] + E[12 + i]); let wn = [1e9, 1e9, 1e9], wx = [-1e9, -1e9, -1e9]; for (const v of q.vertexIds()) W(q.position(v)).forEach((c, i) => { wn[i] = Math.min(wn[i], c / F); wx[i] = Math.max(wx[i], c / F); }); return { box: [...wn, ...wx].map((v) => +v.toFixed(4)), vol: q.massProperties()?.volume / F ** 3, matrix: Array.from(res.inst.matrix.elements).map((v) => +v.toFixed(4)).join(',') };
    }, { path, prof });
    const same = got.box && got.box.every((v, i) => Math.abs(v - want[i]) < 1e-3);
    console.log(`${label}\n   -> ${got.box ? (same ? 'STAYS where drawn' : 'DOES NOT match') : 'no result'} got ${JSON.stringify(got.box ?? got.status)} want ${JSON.stringify(want)} vol ${got.vol?.toFixed(3)} matrix ${got.matrix}`);
}
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await close();
