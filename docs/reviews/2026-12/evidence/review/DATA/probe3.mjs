// Probe 3: what erased geometry leaves in a save; `since` across repeated reloads; how to reset it;
// whether a color in the kernel's record follows a split.
// Run: node probe3.mjs
const KP = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K = await import(KP + 'index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
const box = async (m, x, y, s = 1) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x, y, x + s, y + s, 0) }, height: s });
const bytes = (o) => JSON.stringify(o).length;
const parts = (mesh) => Object.fromEntries(Object.entries(mesh).map(([k, v]) => [k, `${Array.isArray(v) ? v.length : '-'} recs / ${bytes(v)} B`]));
const reloadDoc = (d) => K.loadModel(JSON.parse(JSON.stringify(d)), { tolerances: 'keep' }).model;

// --- A. the app's way of making a group: clone, then erase everything else (app.js isolate, line 295)
{
    const m = newModel();
    for (let i = 0; i < 30; i++) await box(m, i * 2, 0);
    const q = K.query(m), keep = q.faceIds()[0];
    console.log('A. source model', JSON.stringify(q.counts()), parts(K.saveModel(m).mesh));
    const c = m.clone(), qc = K.query(c);
    await K.erase(c, { entityIds: qc.faceIds().filter((f) => f !== keep) });
    const keepE = new Set(qc.face(keep).edgeIds.map((e) => qc.edgeIdOf(e)));
    const loose = qc.edgeIds().filter((e) => !keepE.has(e));
    if (loose.length) await K.erase(c, { entityIds: loose });
    const s = K.saveModel(c);
    console.log('A. isolated one face: counts', JSON.stringify(qc.counts()), '\n   ', parts(s.mesh));
    console.log('A. a carrier record:', JSON.stringify(s.mesh.carriers?.[0]), '| carrierOfFace[0]:', JSON.stringify(s.mesh.carrierOfFace?.[0]), '| carrierOfHalfEdge[0]:', JSON.stringify(s.mesh.carrierOfHalfEdge?.[0]));
    const faceIds = new Set(s.mesh.faces.map((f) => f.id)), heIds = new Set(s.mesh.halfEdges.map((h) => h.id));
    const cf = s.mesh.carrierOfFace || [], ch = s.mesh.carrierOfHalfEdge || [];
    const keyOf = (r) => Array.isArray(r) ? r[0] : (r.face ?? r.halfEdge ?? r.id);
    console.log('A. carrierOfFace rows naming a face no longer in the model:', cf.filter((r) => !faceIds.has(keyOf(r))).length, 'of', cf.length,
        '| carrierOfHalfEdge rows naming a half-edge no longer in the model:', ch.filter((r) => !heIds.has(keyOf(r))).length, 'of', ch.length);
    // does a reload shed them?
    const again = K.saveModel(reloadDoc(s));
    console.log('A. after save, load, save: mesh bytes', bytes(s.mesh), '->', bytes(again.mesh), parts(again.mesh));
}

// --- B. `since` over repeated autosave/reload cycles (what every page reload does)
{
    let m = newModel(); await box(m, 0, 0);
    let d = K.saveModel(m);
    const first = d.version;
    for (let cycle = 1; cycle <= 4; cycle++) {
        m = reloadDoc(d);
        for (let i = 0; i < 5; i++) { const r = await K.draw.line(m, { points: [[0.1 * (i + 1) + cycle, 5, 0], [0.1 * (i + 1) + cycle, 6, 0]] }); await K.erase(m, { entityIds: r.value.halfEdgeIds }); }
        d = K.saveModel(m);
        console.log(`B. cycle ${cycle}: total bytes ${bytes(d)} | mesh ${bytes(d.mesh)} | since ${bytes(d.since)} | edits ${d.since.edits?.length} | since.version is the first save's: ${d.since.version === first}`);
    }
    // two ways a host can drop the lineage
    const { version, since, ...bare } = d;
    const m2 = reloadDoc(bare);
    await K.draw.line(m2, { points: [[0, 5, 0], [0, 6, 0]] });
    console.log('B. loaded without version and since, then edited: has since', 'since' in K.saveModel(m2), '| total bytes', bytes(K.saveModel(m2)));
    const { since: _s, ...noSince } = d;
    const m3 = reloadDoc(noSince);
    await K.draw.line(m3, { points: [[0, 5, 0], [0, 6, 0]] });
    const s3 = K.saveModel(m3);
    console.log('B. loaded with version but without since, then edited: since edits', s3.since?.edits?.length, '| since.version is that save\'s', s3.since?.version === d.version);
}

// --- C. does a color in the kernel's face record follow a split of that face?
{
    const m = newModel(); await K.draw.rectangle(m, { corners: rect(0, 0, 2, 2, 0) });
    const d = JSON.parse(JSON.stringify(K.saveModel(m)));
    d.mesh.faces[0].color = '#a8482e'; d.mesh.faces[0].tags = ['roofing'];
    const L = K.loadModel(d, { tolerances: 'keep' }).model, q = K.query(L);
    const r = await K.draw.line(L, { points: [[1, 0, 0], [1, 2, 0]] });
    console.log('\nC. split of the colored face: became', JSON.stringify(r.became.faces));
    console.log('C. colors', JSON.stringify(q.faceIds().map((f) => [f, q.face(f).color ?? null, q.face(f).tags ?? null])));
    const e = await K.erase(L, { entityIds: [q.edgeIds().find((id) => q.edge(id).faceIds.length === 2)] });
    console.log('C. erase the dividing edge (merge): ok', e.ok, JSON.stringify(q.faceIds().map((f) => [f, q.face(f).color ?? null])));
}
