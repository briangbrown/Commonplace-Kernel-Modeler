// How many transactions stay undoable when one transaction records more than one
// kernel step on the same model? trimHistory (app.js:198-209) caps the list at
// UNDO_CAP transactions AND at 48 kernel steps per model.
//   node make-core.mjs && node undo-depth-multistep.mjs
const C = await import('./core.generated.mjs');
const { K, THREE, FT, doc, ops, history } = C;
await K.loadKernel();
const V = (x, y, z) => new THREE.Vector3(x * FT, y * FT, z * FT);
const fresh = async () => { await ops.replaceDocument('New', { root: new C.Part(), defs: new Map(), insts: [] }); history.undo.length = 0; history.redo.length = 0; };
const kernelSteps = (tx) => tx.steps.filter((s) => s.model).length;

// Case A: Offset (inset) on a rectangle. Each commit is offset + erase of the corner edges (workaround 4).
await fresh();
{
    let r = await ops.rectangle([V(0, 0, 0), V(100, 0, 0), V(100, 100, 0), V(0, 100, 0)]);
    let face = r.faces[0];
    const perTx = [];
    let done = 0;
    for (let i = 0; i < 40; i++) {
        const res = await ops.inset(face, 0.5 * FT);
        if (!res) { console.log('inset refused at', i, C.host.status.at(-1)?.text); break; }
        done++;
        perTx.push(kernelSteps(history.undo.at(-1)));
        face = res.ids[0];
    }
    const labels = history.undo.map((t) => t.label);
    console.log('A. insets committed:', done, '| kernel steps per Offset transaction (first 5):', perTx.slice(0, 5).join(','),
        '| transactions held:', history.undo.length, '| of which Offset:', labels.filter((l) => l === 'Offset').length,
        '| kernel steps held on the root model:', history.undo.reduce((n, t) => n + kernelSteps(t), 0));
    let undone = 0;
    const faces0 = doc.root.q.counts().faceCount;
    while (history.undo.length) { await C.undoAction(); undone++; }
    console.log('   undone:', undone, '| faces before undoing:', faces0, '| faces after undoing everything held:', doc.root.q.counts().faceCount,
        '(1 would mean the rectangle alone; 0 an empty model)');
}

// Case B: single-step transactions for comparison (Push/Pull on a box).
await fresh();
{
    const r = await ops.rectangle([V(0, 0, 0), V(4, 0, 0), V(4, 4, 0), V(0, 4, 0)]);
    await ops.push(r.faces[0], 1 * FT);
    const top = () => doc.root.q.faceIds().find((f) => { const fc = doc.root.q.face(f); return fc.normal && fc.normal[2] > 0.9; });
    let done = 0;
    for (let i = 0; i < 60; i++) { const t = top(); if (!t) break; const ok = await ops.push(t, 0.1 * FT); if (ok) done++; }
    console.log('B. pushes committed:', done, '| transactions held:', history.undo.length,
        '| kernel steps held on the root model:', history.undo.reduce((n, t) => n + kernelSteps(t), 0));
}
