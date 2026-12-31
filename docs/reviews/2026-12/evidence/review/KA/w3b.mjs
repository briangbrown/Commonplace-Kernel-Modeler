// Workaround 3 again, with the profile kept clear of the loop (the first attempt in w23.mjs let the profile's
// bottom edge overlap a loop edge, which split the loop into an open chain).
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const res = (r) => r.ok ? `ok created f${r.created.faces.length} notices ${JSON.stringify(r.notices)}` : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`;
for (const [label, loopPts] of [['flat closed loop (its face erased)', [[0, 0, 0], [0, 10, 0], [10, 10, 0], [10, 0, 0]]], ['skew closed loop (no face forms)', [[0, 0, 0], [0, 10, 0], [10, 10, 4], [10, 0, 0]]]]) {
    const m = new K.Model();
    const p = await K.draw.rectangle(m, { corners: [[20, 0, 0], [21, 0, 0], [21, 0, 1], [20, 0, 1]] });
    const loop = await K.draw.line(m, { points: loopPts, closed: true });
    if (loop.created.faces.length) await K.erase(m, { entityIds: loop.created.faces });
    const q = K.query(m); const wires = q.edgeIds().filter((e) => q.edge(e).wire);
    const ends = new Map(); for (const e of wires) for (const v of [q.edge(e).start, q.edge(e).end]) ends.set(v, (ends.get(v) || 0) + 1);
    console.log(`${label}: ${wires.length} wire edges, every vertex on two of them: ${[...ends.values()].every((n) => n === 2)}`);
    console.log('   canRun:', JSON.stringify(await K.canRun(m, 'sweep', { profileFaceId: p.created.faces[0], pathEdgeIds: wires })));
    console.log('   sweep:', res(await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: wires })));
}
