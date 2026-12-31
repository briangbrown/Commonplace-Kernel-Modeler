// As premirror.mjs, but the L is drawn turned by an angle (default 20 degrees) in its plane, so no edge is level or plumb.
// For an L-shaped profile P, a straight path from its vertex mean: draw R(P) for each in-plane mirror R about the mean,
// with each outline start and winding, sweep, and see whether the solid's start section is P itself.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]], meanUV = [8 / 6, 1];
const MIRRORS = { 'mirror u': [-1, 0, 0, 1], 'mirror v': [1, 0, 0, -1], 'mirror diag': [0, 1, 1, 0], 'mirror anti': [0, -1, -1, 0] };
const z0 = (x) => (Math.abs(x) < 5e-4 ? 0 : x);
const keyOf = (pts) => pts.map(([a, b]) => `${z0(a).toFixed(3)},${z0(b).toFixed(3)}`).sort().join(' ');
const TILT = (Number(process.argv[2] || 20) * Math.PI) / 180; const rel = L.map(([a, b]) => [a - meanUV[0], b - meanUV[1]]).map(([a, b]) => [a * Math.cos(TILT) - b * Math.sin(TILT), a * Math.sin(TILT) + b * Math.cos(TILT)]);
const want = keyOf(rel);
async function section(u, v, dirSign, relPts) {
    const U = new Vector3(...u), V = new Vector3(...v), N = new Vector3().crossVectors(U, V).multiplyScalar(dirSign);
    const origin = new Vector3(5, 7, 9); // the vertex mean, away from the world origin
    const P3 = ([a, b]) => origin.clone().addScaledVector(U, a).addScaledVector(V, b);
    const m = new K.Model();
    const p = await K.draw.line(m, { points: relPts.map((x) => { const q = P3(x); return [q.x, q.y, q.z]; }), closed: true });
    const end = origin.clone().addScaledVector(N, 10);
    const line = await K.draw.line(m, { points: [[origin.x, origin.y, origin.z], [end.x, end.y, end.z]] });
    const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
    if (!s.ok) return 'refused';
    const q = K.query(m), cap = [];
    for (const id of q.vertexIds()) { const P = new Vector3(...q.position(id)).sub(origin); if (Math.abs(P.dot(N)) < 1e-6 && P.length() > 1e-6) cap.push([P.dot(U), P.dot(V)]); }
    return keyOf(cap);
}
const planes = { XZ: [[1, 0, 0], [0, 0, 1]], YZ: [[0, 1, 0], [0, 0, 1]], XY: [[1, 0, 0], [0, 1, 0]] };
for (const [name, [u, v]] of Object.entries(planes)) for (const sign of [1, -1]) {
    const hits = [];
    for (const [mname, [m00, m01, m10, m11]] of Object.entries(MIRRORS)) {
        const mirrored = rel.map(([a, b]) => [m00 * a + m01 * b, m10 * a + m11 * b]);
        for (const rev of [false, true]) for (let s = 0; s < 6; s++) {
            let pts = mirrored.slice(s).concat(mirrored.slice(0, s)); if (rev) pts = pts.slice().reverse();
            if (await section(u, v, sign, pts) === want) hits.push(`${mname}/start ${s}${rev ? '/reversed' : ''}`);
        }
    }
    console.log(`profile in ${name}, path ${sign > 0 ? 'along' : 'against'} u x v: ${hits.length} of 48 mirrored drawings give the profile as drawn${hits.length ? ' (e.g. ' + hits.slice(0, 3).join('; ') + ')' : ''}`);
}
