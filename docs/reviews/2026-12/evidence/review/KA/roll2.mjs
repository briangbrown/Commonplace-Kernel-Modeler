// Characterize the roll sweep gives a profile about a straight path that starts at the profile's mean point.
// For each path direction and each outline start/winding, report the roll (0, 90, 180, 270 degrees) read from bounds.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
const meanUV = [8 / 6, 1];
async function roll(u, v, dirSign, shift, reverse) {
    const U = new Vector3(...u), V = new Vector3(...v), N = new Vector3().crossVectors(U, V).multiplyScalar(dirSign);
    let uv = L.slice(shift).concat(L.slice(0, shift)); if (reverse) uv = uv.slice().reverse();
    const pts = uv.map(([a, b]) => new Vector3().addScaledVector(U, a).addScaledVector(V, b));
    const mean = new Vector3().addScaledVector(U, meanUV[0]).addScaledVector(V, meanUV[1]);
    const m = new K.Model();
    const p = await K.draw.line(m, { points: pts.map((q) => [q.x, q.y, q.z]), closed: true });
    const end = mean.clone().addScaledVector(N, 10);
    const line = await K.draw.line(m, { points: [[mean.x, mean.y, mean.z], [end.x, end.y, end.z]] });
    const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
    if (!s.ok) return 'ref';
    const q = K.query(m); let lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const id of q.vertexIds()) { const P = new Vector3(...q.position(id)).sub(mean); const a = P.dot(U), b = P.dot(V); lo = [Math.min(lo[0], a), Math.min(lo[1], b)]; hi = [Math.max(hi[0], a), Math.max(hi[1], b)]; }
    const key = [lo[0], hi[0], lo[1], hi[1]].map((x) => x.toFixed(2)).join(',');
    return { '-1.33,1.67,-1.00,1.00': '0', '-1.00,1.00,-1.33,1.67': '90', '-1.67,1.33,-1.00,1.00': '180', '-1.00,1.00,-1.67,1.33': '270' }[key] ?? `?${key}`;
}
const planes = { 'profile in XZ (u=X,v=Z)': [[1, 0, 0], [0, 0, 1]], 'profile in YZ (u=Y,v=Z)': [[0, 1, 0], [0, 0, 1]], 'profile in XY (u=X,v=Y)': [[1, 0, 0], [0, 1, 0]] };
for (const [name, [u, v]] of Object.entries(planes)) {
    for (const sign of [1, -1]) {
        const N = new Vector3().crossVectors(new Vector3(...u), new Vector3(...v)).multiplyScalar(sign);
        const row = [];
        for (const rev of [false, true]) for (let s = 0; s < 6; s++) row.push(await roll(u, v, sign, s, rev));
        console.log(`${name}, path along [${N.x},${N.y},${N.z}]: rolls by outline start 0..5 (as drawn) then 0..5 (reversed winding): ${row.join(' ')}`);
    }
}
