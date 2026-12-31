// In-app: does Plumbline's Follow Me keep an ASYMMETRIC (L-shaped) profile as drawn, or mirror or turn it?
// The profile is an L in the plane square to the path's first edge: long leg 3 ft along the ground, short leg 1 ft wide rising to 2 ft.
// Probes are points half-way along the first path edge: inside the drawn long leg, above it, inside the drawn short leg.
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const cases = [
    // label, path (ft), profile outline (ft), probes (ft): [in the long leg as drawn, above the long leg (empty as drawn), in the short leg as drawn]
    ['straight path along +Y from the L\'s corner; L in the XZ plane', [[0, 0, 0], [0, 10, 0]], [[0, 0, 0], [3, 0, 0], [3, 0, 1], [1, 0, 1], [1, 0, 2], [0, 0, 2]], [[2.5, 5, 0.5], [2.5, 5, 1.5], [0.5, 5, 1.5]]],
    ['straight path along +X from the L\'s corner; L in the YZ plane', [[0, 0, 0], [10, 0, 0]], [[0, 0, 0], [0, 3, 0], [0, 3, 1], [0, 1, 1], [0, 1, 2], [0, 0, 2]], [[5, 2.5, 0.5], [5, 2.5, 1.5], [5, 0.5, 1.5]]],
    ['path +Y then +X; L in the XZ plane', [[0, 0, 0], [0, 10, 0], [8, 10, 0]], [[0, 0, 0], [3, 0, 0], [3, 0, 1], [1, 0, 1], [1, 0, 2], [0, 0, 2]], [[2.5, 4, 0.5], [2.5, 4, 1.5], [0.5, 4, 1.5]]],
    ['closed 12 x 8 loop; L against the outside of the front edge (an eaves profile)', [[0, 0, 0], [12, 0, 0], [12, 8, 0], [0, 8, 0], [0, 0, 0]], [[6, 0, 0], [6, -3, 0], [6, -3, 1], [6, -1, 1], [6, -1, 2], [6, 0, 2]], [[3, -2.5, 0.5], [3, -2.5, 1.5], [3, -0.5, 1.5]]],
];
for (const [label, path, prof, probes] of cases) {
    await page.evaluate(() => plumbline.ops.replaceDocument('New', { root: new (plumbline.doc.root.constructor)(), defs: new Map(), insts: [] }));
    const got = await page.evaluate(async ({ path, prof, probes }) => {
        const { doc, ops, K, defOf } = plumbline, F = 0.3048, m = doc.root.model;
        const p = await ops.line(path.map((q) => new plumbline.THREE.Vector3(...q.map((c) => c * F))));
        const f = await K.draw.line(m, { points: prof.map((q) => q.map((c) => c * F)), closed: true });
        plumbline.syncView();
        const res = await ops.followMe(p.halfEdgeIds, f.created.faces[0]);
        if (!res) return { status: document.querySelector('#status').textContent };
        const part = defOf(res.inst).part, q = part.q;
        const identity = Array.from(res.inst.matrix.elements).every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-9);
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const v of q.vertexIds()) q.position(v).forEach((c, i) => { mn[i] = Math.min(mn[i], c / F); mx[i] = Math.max(mx[i], c / F); });
        return { identity, box: [...mn, ...mx].map((v) => +v.toFixed(3)), vol: +(q.massProperties()?.volume / F ** 3).toFixed(3), probes: probes.map((pt) => q.classifyPointInBody(pt.map((c) => c * F))) };
    }, { path, prof, probes });
    const verdict = got.probes ? (got.probes.join(',') === 'in,out,in' ? 'AS DRAWN' : 'NOT as drawn') : 'no result';
    console.log(`${label}\n   -> ${verdict}: probes [long leg, above it, short leg] = ${JSON.stringify(got.probes ?? got.status)} (as drawn would be in,out,in); bounds ${JSON.stringify(got.box)} vol ${got.vol} identity matrix ${got.identity}`);
}
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await close();
