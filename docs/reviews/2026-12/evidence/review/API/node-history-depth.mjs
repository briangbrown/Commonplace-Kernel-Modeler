// How deep is a kernel model's own undo history: a fresh model, a clone, a loaded model?   node node-history-depth.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const out = { defaultMeshHistory: new K.MeshHistory().maxStackSize };
const fresh = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });          // as app.js:74 makes them
await K.draw.rectangle(fresh, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] });
// Count how many single steps each kind of model can actually undo after 60 edits.
async function depth(m) {
    let made = 0;
    for (let i = 0; i < 60; i++) { const r = await K.draw.line(m, { points: [[10 + i, 0, 0], [10 + i, 1, 0]] }); if (r.ok) made++; }
    let undone = 0; while (K.undo(m)) { undone++; if (undone > 100) break; }
    return { editsMade: made, undoStepsAvailable: undone };
}
const loaded = K.loadModel(K.saveModel(fresh), { tolerances: 'keep' });
const clone = fresh.clone();
out.loadedModel = loaded.ok ? await depth(loaded.model) : loaded.error;
out.clonedModel = await depth(clone);
out.freshModelAsTheAppMakesIt = await depth(new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) }));
// groupTop: can many kernel steps be folded into one?
const h = new K.MeshHistory({ maxStackSize: 400 });
const g = new K.Model({ history: h });
for (let i = 0; i < 60; i++) await K.draw.line(g, { points: [[i, 0, 0], [i, 1, 0]] });
const edgesBefore = K.query(g).counts().edgeCount;
let folded = null, foldError = null;
try { folded = h.groupTop(60, 'Sixty lines'); } catch (e) { foldError = String(e.message || e); }
const oneUndo = K.undo(g);
const edgesAfterOneUndo = K.query(g).counts().edgeCount;
const oneRedo = K.redo(g);
out.groupTop = { isFunction: typeof h.groupTop === 'function', folded: !!folded, foldError, edgesBefore, oneUndoReturned: !!oneUndo, edgesAfterOneUndo,
    oneRedoReturned: !!oneRedo, edgesAfterOneRedo: K.query(g).counts().edgeCount };
console.log(JSON.stringify(out, null, 1));
