// Is the mirror in roll3/mirror.mjs tied to the path touching the profile's outline? Kernel 0.2.0, Node.
// Right trapezoid in the plane y = 0: (0,0) (4,0) (4,1) (0,3): tall side at x = 0. Vertex mean (2, 1.25) is inside the face.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const T = [[0, 0], [4, 0], [4, 1], [0, 3]], mean = [2, 1.25];
const r = (v) => v.map((x) => Math.round(x * 1000) / 1000);
for (const [label, start, dir] of [['path from the vertex mean (inside the face), along +Y', [mean[0], 0, mean[1]], 1], ['path from the vertex mean, along -Y', [mean[0], 0, mean[1]], -1], ['path from a point clear of the profile (20, 0, 20), along +Y', [20, 0, 20], 1]]) {
    for (const order of ['as listed', 'reversed']) {
        const m = new K.Model();
        const pts = order === 'reversed' ? T.slice().reverse() : T;
        const p = await K.draw.line(m, { points: pts.map(([x, z]) => [x, 0, z]), closed: true });
        const line = await K.draw.line(m, { points: [start, [start[0], 10 * dir, start[2]]] });
        const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
        const q = K.query(m);
        const sec = q.vertexIds().map((id) => q.position(id)).filter((P) => Math.abs(P[1]) < 1e-6 && Math.hypot(P[0] - start[0], P[2] - start[2]) > 1e-6).map((P) => r([P[0] - start[0], P[2] - start[2]]));
        // the drawn profile about its own mean, for comparison
        const drawn = T.map(([x, z]) => r([x - mean[0], z - mean[1]]));
        const key = (a) => a.map((v) => v.join(',')).sort().join(' ');
        const sym = { 'as drawn': (x, z) => [x, z], 'turned 180': (x, z) => [-x, -z], 'mirror left-right': (x, z) => [-x, z], 'mirror up-down': (x, z) => [x, -z], 'turned 90': (x, z) => [-z, x], 'turned 270': (x, z) => [z, -x], 'mirror diagonal': (x, z) => [z, x], 'mirror anti-diagonal': (x, z) => [-z, -x] };
        const found = Object.entries(sym).find(([, f]) => key(drawn.map(([x, z]) => r(f(x, z)))) === key(sec))?.[0] ?? `none (${JSON.stringify(sec)})`;
        console.log(`${label}; outline ${order}: ${s.ok ? 'ok' : s.error.code}; start section about the path start is the drawn profile ${found}`);
    }
}
