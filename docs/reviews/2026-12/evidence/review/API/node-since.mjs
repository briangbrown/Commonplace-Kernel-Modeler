// How the kernel's own edit record (MeshDocument.since.edits) accumulates across saves,
// as Plumbline calls saveModel on every autosave.   node node-since.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const out = {};
const rectAt = (x) => [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]];

// A model made fresh (as the sample building and "New" are), saved after each edit.
const fresh = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
out.fresh = [];
for (let i = 0; i < 3; i++) {
    await K.draw.rectangle(fresh, { corners: rectAt(i * 2) });
    const d = K.saveModel(fresh);
    out.fresh.push({ hasSince: !!d.since, edits: d.since?.edits?.length ?? null, bytes: JSON.stringify(d).length });
}

// A model loaded from a save (as a reload from autosave, or Open, makes them), saved after each edit.
const loaded = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(fresh))), { tolerances: 'keep' }).model;
out.loaded = [];
for (let i = 3; i < 9; i++) {
    await K.draw.rectangle(loaded, { corners: rectAt(i * 2) });
    const d = K.saveModel(loaded);
    out.loaded.push({ hasSince: !!d.since, edits: d.since?.edits?.length ?? null, sinceBytes: d.since ? JSON.stringify(d.since).length : 0, bytes: JSON.stringify(d).length });
}
// Undo takes the record back; a clone keeps ids.
K.undo(loaded);
out.afterUndo = K.saveModel(loaded).since?.edits?.length ?? null;
const c = loaded.clone();
out.cloneKeepsIds = JSON.stringify(K.query(c).faceIds()) === JSON.stringify(K.query(loaded).faceIds());
out.cloneSince = !!K.saveModel(c).since;
console.log(JSON.stringify(out, null, 1));
