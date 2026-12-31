// Does the INTERNAL placed sweep (./step-support, not a host API) keep an asymmetric profile exactly as drawn? Kernel 0.2.0, Node.
// L in the plane y = 0 (long leg x 0..3, z 0..1; short leg x 0..1, z 1..2); path from its corner along +Y, then +X.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const S = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/step-support.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
const probes = { 'in the long leg as drawn': [2.5, 5, 0.5], 'above the long leg': [2.5, 5, 1.5], 'in the short leg as drawn': [0.5, 5, 1.5] };
for (const tilt of [0, 20]) for (const shift of [0, 2, 5]) {
    const t = tilt * Math.PI / 180, rot = ([a, b]) => [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)];
    const uv = L.slice(shift).concat(L.slice(0, shift)).map(rot);
    const m = new K.Model();
    await K.draw.line(m, { points: uv.map(([a, b]) => [a, 0, b]), closed: true });
    const line = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [6, 10, 0]] });
    const q = K.query(m);
    const r = await S.pathSweepPlaced(S.meshVerbContext(S.meshOf(m)), { profileFaceId: q.faceIds()[0], pathEdgeIds: line.value.halfEdgeIds },
        { basis: { centroid: new Vector3(0, 0, 0), u: new Vector3(-1, 0, 0), v: new Vector3(0, 0, 1) }, up: new Vector3(0, 0, 1) });
    const res = Object.entries(probes).map(([, p]) => { const [a, b] = rot([p[0], p[2]]); return q.classifyPointInBody([a, p[1], b]); });
    console.log(`L turned ${tilt} degrees in its plane, outline start ${shift}: ${r.ok ? 'ok' : 'REFUSED ' + r.error?.code}, probes [long leg, above it, short leg] = ${res.join(',')} (as drawn: in,out,in), volume ${q.massProperties()?.volume?.toFixed(2)}, closed ${q.bodies().map((b) => b.closed).join()}, problems ${K.validate(m).problems.length}`);
}
