// Do kernel ids survive undo and redo?   node node-undo-ids.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] });
const face = r.created.faces[0];
const p = await K.offset(m, { mode: 'push', faceIds: [face], distance: 2 });
const afterPush = K.query(m).faceIds().slice().sort();
K.undo(m);
const afterUndo = K.query(m).faceIds();
K.redo(m);
const afterRedo = K.query(m).faceIds().slice().sort();
console.log(JSON.stringify({ pushOk: p.ok, facesAfterPush: afterPush.length, afterUndo: { faces: afterUndo.length, originalFaceStillNamed: afterUndo.includes(face) },
    afterRedo: { faces: afterRedo.length, sameIdsAsBeforeUndo: JSON.stringify(afterRedo) === JSON.stringify(afterPush) } }, null, 1));
