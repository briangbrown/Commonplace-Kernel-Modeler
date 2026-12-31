// When does the public sweep mirror a profile? Kernel 0.2.0, Node.
// Three asymmetric profiles in the plane y = 0, each drawn with every outline start and both windings, swept along a straight
// path from the profile's vertex mean, along +Y and along -Y. For each: is the solid's start section a turn of the drawn profile
// (about the path), or its mirror image? Tabulated against whether the path runs with or against the face normal the kernel reports.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const SHAPES = {
    'L, vertex mean on its outline': [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]],
    'thick L, vertex mean inside': [[0, 0], [3, 0], [3, 2], [2, 2], [2, 3], [0, 3]],
    'right trapezoid, vertex mean inside': [[0, 0], [4, 0], [4, 1], [0, 3]],
};
const SYM = { 'turn 0': [1, 0, 0, 1], 'turn 90': [0, -1, 1, 0], 'turn 180': [-1, 0, 0, -1], 'turn 270': [0, 1, -1, 0], 'mirror': [-1, 0, 0, 1], 'mirror ': [1, 0, 0, -1], 'mirror  ': [0, 1, 1, 0], 'mirror   ': [0, -1, -1, 0] };
const z0 = (x) => (Math.abs(x) < 5e-4 ? 0 : x);
const keyOf = (pts) => pts.map(([a, b]) => `${z0(a).toFixed(3)},${z0(b).toFixed(3)}`).sort().join(' ');
for (const [name, shape] of Object.entries(SHAPES)) {
    const mean = [shape.reduce((s, p) => s + p[0], 0) / shape.length, shape.reduce((s, p) => s + p[1], 0) / shape.length];
    const rel = shape.map(([a, b]) => [a - mean[0], b - mean[1]]);
    const table = Object.fromEntries(Object.entries(SYM).map(([n, [m00, m01, m10, m11]]) => [keyOf(rel.map(([a, b]) => [m00 * a + m01 * b, m10 * a + m11 * b])), n.trim()]));
    const tally = {};
    for (const dir of [1, -1]) for (const rev of [false, true]) for (let s = 0; s < shape.length; s++) {
        let pts = shape.slice(s).concat(shape.slice(0, s)); if (rev) pts = pts.slice().reverse();
        const m = new K.Model();
        const p = await K.draw.line(m, { points: pts.map(([x, z]) => [x, 0, z]), closed: true });
        const line = await K.draw.line(m, { points: [[mean[0], 0, mean[1]], [mean[0], 10 * dir, mean[1]]] });
        const face = K.query(m).faceIds()[0], n = K.query(m).face(face).normal;
        const sres = await K.sweep(m, { profileFaceId: face, pathEdgeIds: line.value.halfEdgeIds });
        const q = K.query(m);
        const sec = q.vertexIds().map((id) => q.position(id)).filter((P) => Math.abs(P[1]) < 1e-6 && Math.hypot(P[0] - mean[0], P[2] - mean[1]) > 1e-6).map((P) => [P[0] - mean[0], P[2] - mean[1]]);
        const what = sres.ok ? (table[keyOf(sec)] ?? 'other') : 'refused';
        const k = `path ${n[1] * dir > 0 ? 'with' : 'against'} the face normal -> ${what.startsWith('turn') ? 'turned (' + what + ')' : what}`;
        tally[k] = (tally[k] || 0) + 1;
    }
    console.log(`\n${name}:`); for (const [k, v] of Object.entries(tally).sort()) console.log(`   ${v} x ${k}`);
}
