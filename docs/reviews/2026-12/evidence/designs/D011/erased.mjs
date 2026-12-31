// D011 probe H: after a line (and a rectangle) is drawn and erased, do the kernel's records still hold its coordinates?
// Run: node erased.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const box = (m, x, h = 1) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] }, height: h });
const out = {};
const marks = ['7.3125', '9.4375', '5.8125', '11.5625', '13.6875'];   // coordinates used nowhere else
const found = (text) => marks.filter((k) => text.includes(k));
const ids = (res) => { const s = new Set(); const walk = (v) => { if (typeof v === 'string') s.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(res); return s; };

for (const mode of ['fullSave', 'recordsOnly']) {
    const m0 = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
    must(await box(m0, 0), 'box');
    const s0 = K.saveModel(m0);
    const doc = mode === 'fullSave' ? JSON.parse(JSON.stringify(s0)) : { format: s0.format, formatVersion: s0.formatVersion, mesh: JSON.parse(JSON.stringify(s0.mesh)) };
    const m = must(K.loadModel(doc, { tolerances: 'keep' }), 'load').model;
    const before = JSON.stringify(K.saveModel(m).mesh);
    const q0 = K.query(m);
    const edgesBefore = new Set(q0.edgeIds());
    // A free line in space, away from the box.
    const line = must(await K.draw.line(m, { points: [[7.3125, 9.4375, 0], [5.8125, 11.5625, 0]] }), 'line');
    const mid = JSON.stringify(K.saveModel(m).mesh);
    const q1 = K.query(m);
    const newEdges = q1.edgeIds().filter((id) => !edgesBefore.has(id));
    must(await K.erase(m, { entityIds: newEdges }), 'erase line');
    // A rectangle (a face) on its own plane, then erased.
    const facesBefore = new Set(K.query(m).faceIds());
    must(await K.draw.line(m, { points: [[20, 20, 13.6875], [21, 20, 13.6875], [21, 21, 13.6875], [20, 21, 13.6875]], closed: true }), 'rect');
    const q2 = K.query(m);
    const newFaces = q2.faceIds().filter((id) => !facesBefore.has(id));
    const midRect = JSON.stringify(K.saveModel(m).mesh);
    must(await K.erase(m, { entityIds: newFaces }), 'erase face');
    const q3 = K.query(m);
    const loose = q3.edgeIds().filter((id) => !edgesBefore.has(id));
    if (loose.length) must(await K.erase(m, { entityIds: loose }), 'erase loose edges');
    const end = K.saveModel(m);
    const recText = JSON.stringify(end.mesh), fullText = JSON.stringify(end);
    out[mode] = {
        newEdges: newEdges.length, newFaces: newFaces.length, looseEdgesErased: loose.length,
        marksInRecordsWhileDrawn: found(mid), marksInRecordsWithRect: found(midRect),
        marksInRecordsAfterErase: found(recText),
        marksInFullSaveAfterErase: found(fullText),
        hasSince: 'since' in end,
        recordsEqualBefore: recText === before,
        carriersBefore: Object.keys(JSON.parse(before).carriers || {}).length ?? null,
        carriersAfter: Object.keys(end.mesh.carriers || {}).length ?? null,
        recordBytesBefore: before.length, recordBytesAfter: recText.length,
    };
}
console.log(JSON.stringify(out, null, 1));
