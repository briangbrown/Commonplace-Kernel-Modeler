// D011 probe H3: does the kernel load records from which the unused ("ghost") surface records were removed? Run: node erased3.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const m0 = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
must(await K.draw.cuboid(m0, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 }), 'box');
const s0 = K.saveModel(m0);
const wrap = (mesh) => ({ format: s0.format, formatVersion: s0.formatVersion, mesh });
const m = must(K.loadModel(wrap(JSON.parse(JSON.stringify(s0.mesh))), { tolerances: 'keep' }), 'load').model;
const e0 = new Set(K.query(m).edgeIds()), f0 = new Set(K.query(m).faceIds());
must(await K.draw.line(m, { points: [[20.25, 20.5, 13.6875], [21.25, 20.5, 13.6875], [21.25, 21.5, 13.6875], [20.25, 21.5, 13.6875]], closed: true }), 'rect');
must(await K.erase(m, { entityIds: K.query(m).faceIds().filter((f) => !f0.has(f)) }), 'erase face');
const loose = K.query(m).edgeIds().filter((e) => !e0.has(e));
if (loose.length) must(await K.erase(m, { entityIds: loose }), 'erase edges');
const withGhosts = JSON.parse(JSON.stringify(K.saveModel(m).mesh));
const stripped = JSON.parse(JSON.stringify(withGhosts));
stripped.carriers = stripped.carriers.filter((c) => !c.ghost);
const out = { carriersWith: withGhosts.carriers.length, carriersStripped: stripped.carriers.length };
const r = K.loadModel(wrap(stripped), { tolerances: 'keep' });
out.strippedLoads = r.ok; out.refusal = r.ok ? null : r.error?.code;
if (r.ok) {
    out.problems = K.validate(r.model).problems.length;
    out.faces = K.query(r.model).faceIds().length; out.edges = K.query(r.model).edgeIds().length;
    const again = K.saveModel(r.model).mesh;
    out.resavedCarriers = again.carriers.length;
    out.resaveEqualsOriginalBox = JSON.stringify(again) === JSON.stringify(s0.mesh);
    const e = await K.draw.cuboid(r.model, { base: { kind: 'rectangle', corners: [[3, 0, 0], [4, 0, 0], [4, 1, 0], [3, 1, 0]] }, height: 1 });
    out.editAfterStripOk = e.ok; out.problemsAfterEdit = K.validate(r.model).problems.length;
}
console.log(JSON.stringify(out, null, 1));
