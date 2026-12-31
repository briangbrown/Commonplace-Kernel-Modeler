// Undo depth where the app's cap (48 kernel steps per model, app.js:204) meets the kernel's default stack (50).
// A group made from geometry is a clone of the context's model (default history: 50 steps, not the app's 400) on
// which isolate() has already run up to two erases the app does not track (app.js:295-305).
// Case A: 48 tracked edits inside such a group, then 48 undos. Case B: the same in a model loaded from a file.
const C = await import('./core.generated.mjs');
const { K, THREE, FT, doc, ops, selection, history, state } = C;
await K.loadKernel();
const V = (x, y, z) => new THREE.Vector3(x * FT, y * FT, z * FT);
const vol = (part) => { const mp = part.q.massProperties(); return mp?.volume == null ? null : +(mp.volume / FT ** 3).toFixed(3); };
const topFace = (part) => part.q.faceIds().find((f) => { const n = part.q.face(f)?.normal; return n && (n[2] ?? n.z) > 0.9; });
const depthOf = (model) => { let n = 0; while (K.undo(model)) n++; for (let i = 0; i < n; i++) K.redo(model); return n; };

async function run(label, prepare) {
    await ops.replaceDocument('New', { root: new C.Part(), defs: new Map(), insts: [] });
    history.undo.length = 0; history.redo.length = 0;
    const part = await prepare();
    const v0 = vol(part), untracked = depthOf(part.model);
    let refused = 0;
    for (let i = 0; i < 60; i++) { const r = await ops.push(topFace(part), 0.01 * FT); if (!r) refused++; }
    const v60 = vol(part), held = history.undo.length, kernelDepth = depthOf(part.model);
    let undone = 0; while (history.undo.length) { await C.undoAction(); undone++; }
    const vAfter = vol(part);
    // what the volume should be if exactly `undone` pushes were taken back
    const expected = +(v60 - undone * 0.01 * 4 * 4).toFixed(3);
    console.log(label, JSON.stringify({ kernelStepsBeforeAnyTrackedEdit: untracked, pushes: 60, refused, appUndoEntriesHeld: held, kernelUndoDepthAfter60: kernelDepth,
        undone, volumeAfter60: v60, volumeAfterAllUndos: vAfter, expectedIfEveryUndoTookOnePushBack: expected, consistent: Math.abs(vAfter - expected) < 0.002 }));
}
await run('A group made from a box plus stray geometry:', async () => {
    const r = await ops.rectangle([V(0, 0, 0), V(4, 0, 0), V(4, 4, 0), V(0, 4, 0)]);
    await ops.push(r.faces[0], 4 * FT);
    await ops.rectangle([V(10, 0, 0), V(12, 0, 0), V(12, 2, 0), V(10, 2, 0)]);          // other faces, so isolate() erases faces
    await ops.line([V(20, 0, 0), V(22, 0, 0)]);                                          // and a loose edge, so it erases edges too
    const box = doc.root.q.bodies().find((b) => b.closed);
    for (const f of box.faceIds) selection.faces.add(f);
    const g = await ops.makeGroup();
    state.editInst = g.inst;
    history.undo.length = 0;
    return C.defOf(g.inst).part;
});
await run('B root model loaded from a saved file:      ', async () => {
    const r = await ops.rectangle([V(0, 0, 0), V(4, 0, 0), V(4, 4, 0), V(0, 4, 0)]);
    await ops.push(r.faces[0], 4 * FT);
    const next = C.deserializeDoc(JSON.parse(JSON.stringify(C.serializeDoc())));
    await ops.replaceDocument('Open', next);
    history.undo.length = 0;
    return doc.root;
});
await run('C root model of a new document (400 steps):  ', async () => {
    const r = await ops.rectangle([V(0, 0, 0), V(4, 0, 0), V(4, 4, 0), V(0, 4, 0)]);
    await ops.push(r.faces[0], 4 * FT);
    history.undo.length = 0;
    return doc.root;
});
