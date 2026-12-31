// Is the internal placed sweep reachable from the installed package, and does it keep the profile where it stands?
// NOTE: './step-support' is documented as the internal surface for add-on packages, not a host API.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const S = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/step-support.js');
const { Vector3 } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/math.js');
await K.loadKernel();
console.log('step-support exports pathSweepPlaced:', typeof S.pathSweepPlaced, '| meshVerbContext:', typeof S.meshVerbContext, '| export count:', Object.keys(S).length);
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
for (let shift = 0; shift < 6; shift++) {
    const uv = L.slice(shift).concat(L.slice(0, shift));
    const m = new K.Model();
    const p = await K.draw.line(m, { points: uv.map(([a, b]) => [a, 0, b]), closed: true });          // L in the XZ plane
    // the path starts at the profile's corner (0,0,0), and turns once
    const line = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [6, 10, 0]] });
    const q = K.query(m);
    try {
        const ctx = S.meshVerbContext(m);
        const r = await S.pathSweepPlaced(ctx, { profileFaceId: q.faceIds()[0], pathEdgeIds: line.value.halfEdgeIds },
            { basis: { centroid: new Vector3(0, 0, 0), u: new Vector3(-1, 0, 0), v: new Vector3(0, 0, 1) }, up: new Vector3(0, 0, 1) });
        const bb = q.bounds();
        console.log(`outline start ${shift}:`, r.ok ? 'ok' : `REFUSED ${r.error?.code} ${r.error?.message}`, JSON.stringify(bb, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), 'vol', q.massProperties()?.volume?.toFixed(3), 'closed', q.bodies().map((b) => b.closed).join(), 'undo works:', K.undo(m));
    } catch (e) { console.log(`outline start ${shift}: threw`, e.message.slice(0, 200)); }
}
console.log('expected if it stays where drawn: min [0,0,0] max [6+?,10+?,2], x from 0..3 on the first leg');
