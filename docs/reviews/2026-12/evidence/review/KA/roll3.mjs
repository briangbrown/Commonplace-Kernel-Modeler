// Does sweep ever mirror the profile, and can the placement be predicted from the outline order? Kernel 0.2.0, Node.
// For an L-shaped profile and a straight path from its vertex mean: find which of the 8 plane symmetries maps the drawn
// profile onto the solid's start cap, and compare with a prediction from the rule read in the kernel source at HEAD
// (first outline edge -> the frame's `right`; frame from world Z, or world X where the path is vertical).
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
const meanUV = [8 / 6, 1];
const SYM = { 'rot 0': [1, 0, 0, 1], 'rot 90': [0, -1, 1, 0], 'rot 180': [-1, 0, 0, -1], 'rot 270': [0, 1, -1, 0], 'mirror u': [-1, 0, 0, 1], 'mirror v': [1, 0, 0, -1], 'mirror diag': [0, 1, 1, 0], 'mirror anti': [0, -1, -1, 0] };
const z0 = (x) => (Math.abs(x) < 5e-4 ? 0 : x); const keyOf = (pts) => pts.map(([a, b]) => `${z0(a).toFixed(3)},${z0(b).toFixed(3)}`).sort().join(" ");
const rel = L.map(([a, b]) => [a - meanUV[0], b - meanUV[1]]);
const table = Object.fromEntries(Object.entries(SYM).map(([name, [m00, m01, m10, m11]]) => [keyOf(rel.map(([a, b]) => [m00 * a + m01 * b, m10 * a + m11 * b])), name]));
let agree = 0, total = 0; const seen = {};
async function one(u, v, dirSign, shift, reverse) {
    const U = new Vector3(...u), V = new Vector3(...v), N = new Vector3().crossVectors(U, V).multiplyScalar(dirSign);
    let uv = L.slice(shift).concat(L.slice(0, shift)); if (reverse) uv = uv.slice().reverse();
    const P3 = ([a, b]) => new Vector3().addScaledVector(U, a).addScaledVector(V, b);
    const mean = P3(meanUV);
    const m = new K.Model();
    const p = await K.draw.line(m, { points: uv.map((x) => { const q = P3(x); return [q.x, q.y, q.z]; }), closed: true });
    const q0 = K.query(m), outline = q0.face(p.created.faces[0]).outline.map((id) => new Vector3(...q0.position(id)));
    const faceNormal = new Vector3(...q0.face(p.created.faces[0]).normal);
    const end = mean.clone().addScaledVector(N, 10);
    const line = await K.draw.line(m, { points: [[mean.x, mean.y, mean.z], [end.x, end.y, end.z]] });
    const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
    if (!s.ok) return 'refused';
    // actual: the solid's vertices in the start plane, in (U, V) about the mean
    const q = K.query(m), cap = [];
    for (const id of q.vertexIds()) { const P = new Vector3(...q.position(id)).sub(mean); if (Math.abs(P.dot(N)) < 1e-6 && P.length() > 1e-6) cap.push([P.dot(U), P.dot(V)]); }
    const actual = table[keyOf(cap)] ?? "??"; if (actual === "??" && !globalThis.__dbg) { globalThis.__dbg = 1; console.log("DEBUG cap", keyOf(cap), "\nDEBUG table", Object.keys(table).join("\n   ")); }
    // prediction: u = first outline edge, n = Newell normal of the outline (flipped to run with the path), v = n x u;
    // frame: forward = N, right = upRef x forward, up = forward x right, upRef = Z, or X where forward is vertical.
    const newell = new Vector3(); for (let i = 0; i < outline.length; i++) { const a = outline[i], b = outline[(i + 1) % outline.length]; newell.x += (a.y - b.y) * (a.z + b.z); newell.y += (a.z - b.z) * (a.x + b.x); newell.z += (a.x - b.x) * (a.y + b.y); } newell.normalize();
    const forward = N.clone().normalize();
    const predict = (n) => {
        const pu = outline[1].clone().sub(outline[0]).normalize(), pv = new Vector3().crossVectors(n, pu);
        const upRef = Math.abs(forward.z) > 0.999999 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
        const right = new Vector3().crossVectors(upRef, forward).normalize(), up = new Vector3().crossVectors(forward, right).normalize();
        const c = outline.reduce((s2, x) => s2.add(x), new Vector3()).multiplyScalar(1 / outline.length);
        return table[keyOf(outline.map((x) => { const d = x.clone().sub(c); const placed = new Vector3().addScaledVector(right, d.dot(pu)).addScaledVector(up, d.dot(pv)); return [placed.dot(U), placed.dot(V)]; }))] ?? '??';
    };
    const predA = predict(newell), predB = predict(newell.dot(forward) < 0 ? newell.clone().negate() : newell), predC = predict(faceNormal);
    total++; seen[actual] = (seen[actual] || 0) + 1;
    return { actual, predA, predB, predC };
}
const planes = { 'XZ': [[1, 0, 0], [0, 0, 1]], 'YZ': [[0, 1, 0], [0, 0, 1]], 'XY': [[1, 0, 0], [0, 1, 0]] };
const hits = { A: 0, B: 0, C: 0 };
for (const [name, [u, v]] of Object.entries(planes)) for (const sign of [1, -1]) {
    const row = [];
    for (const rev of [false, true]) for (let s = 0; s < 6; s++) { const r = await one(u, v, sign, s, rev); if (r.actual === r.predA) hits.A++; if (r.actual === r.predB) hits.B++; if (r.actual === r.predC) hits.C++; row.push(r.actual); }
    console.log(`profile in ${name}, path ${sign > 0 ? 'along' : 'against'} u x v: ${row.join(' | ')}`);
}
console.log(`\nwhat the start cap is, over ${total} cases: ${JSON.stringify(seen)}`);
console.log(`prediction matches: with the outline's Newell normal ${hits.A}/${total}; with that normal turned to run with the path ${hits.B}/${total}; with the face record's normal ${hits.C}/${total}`);
