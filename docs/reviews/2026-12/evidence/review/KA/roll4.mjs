// One case in full: an L-shaped profile in the XZ plane, swept along a straight path from its vertex mean. Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const r = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];      // (x, z): the long leg lies along +x at the bottom, the short leg stands at x 0..1
for (const dir of [[0, 1, 0], [0, -1, 0]]) {
    const m = new K.Model();
    const p = await K.draw.line(m, { points: L.map(([x, z]) => [x, 0, z]), closed: true });
    const q0 = K.query(m), rec = q0.face(p.created.faces[0]);
    console.log(`\npath along ${JSON.stringify(dir)}\n  drawn profile (x, z): ${JSON.stringify(L)}`);
    console.log(`  face normal ${JSON.stringify(rec.normal)} | outline order as the kernel holds it (x, z): ${JSON.stringify(rec.outline.map((id) => { const P = q0.position(id); return [P[0], P[2]]; }))}`);
    const mean = [8 / 6, 0, 1];
    const line = await K.draw.line(m, { points: [mean, mean.map((c, i) => c + 10 * dir[i])] });
    const s = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: line.value.halfEdgeIds });
    const q = K.query(m);
    const at = (y) => q.vertexIds().map((id) => q.position(id)).filter((P) => Math.abs(P[1] - y) < 1e-6 && Math.hypot(P[0] - mean[0], P[2] - mean[2]) > 1e-6).map((P) => r([P[0], P[2]]));
    console.log(`  sweep ${s.ok ? 'ok' : s.error.code}; solid vertices in the start plane y = 0 (x, z): ${JSON.stringify(at(0))}`);
    console.log(`  solid vertices in the end plane y = ${10 * dir[1]} (x, z): ${JSON.stringify(at(10 * dir[1]))}`);
    console.log(`  bounds ${JSON.stringify(q.bounds())} volume ${q.massProperties()?.volume?.toFixed(3)}`);
}
