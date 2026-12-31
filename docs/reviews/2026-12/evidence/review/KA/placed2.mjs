// Second attempt at the internal placed sweep: pass the model itself, or a context over its mesh.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const S = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/step-support.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
for (const how of ['model', 'meshOf']) for (const shift of [0, 3, 5]) {
    const uv = L.slice(shift).concat(L.slice(0, shift));
    const m = new K.Model();
    await K.draw.line(m, { points: uv.map(([a, b]) => [a, 0, b]), closed: true });
    const line = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [6, 10, 0]] });
    const q = K.query(m);
    try {
        const ctx = how === 'model' ? m : S.meshVerbContext(S.meshOf(m));
        const r = await S.pathSweepPlaced(ctx, { profileFaceId: q.faceIds()[0], pathEdgeIds: line.value.halfEdgeIds },
            { basis: { centroid: new Vector3(0, 0, 0), u: new Vector3(-1, 0, 0), v: new Vector3(0, 0, 1) }, up: new Vector3(0, 0, 1) });
        const bb = q.bounds();
        console.log(`${how}, outline start ${shift}:`, r.ok ? 'ok' : `REFUSED ${r.error?.code} ${r.error?.message}`, JSON.stringify(bb, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), 'vol', q.massProperties()?.volume?.toFixed(3), 'closed', q.bodies().map((b) => b.closed).join(), 'problems', K.validate(m).problems.length);
    } catch (e) { console.log(`${how}, outline start ${shift}: threw`, e.message.slice(0, 200)); }
}
