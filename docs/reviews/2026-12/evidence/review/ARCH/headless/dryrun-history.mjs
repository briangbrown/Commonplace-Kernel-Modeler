// Do the read/preview calls the tools make between an undo and a redo disturb a model's undo or redo stack?
// (redoAction calls K.redo once per kernel step and ignores the boolean it returns: app.js:193-195, 250-261.)
const { K } = await import(process.env.PLUMBLINE + '/vendor.js');
await K.loadKernel?.();
const h = new K.MeshHistory({ maxStackSize: 400 }), m = new K.Model({ history: h });
await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]] });
const f = K.query(m).faceIds()[0];
await K.offset(m, { mode: 'push', faceIds: [f], distance: 2 });
const vol = () => { const v = K.query(m).massProperties().volume; return v == null ? "none" : +v.toFixed(3); };
const snap = () => `undo ${h.undoCount()} canRedo ${h.canRedo()} volume ${vol()}`;
console.log('start:                         ', snap());
K.undo(m);
console.log('after undo:                    ', snap());
const face = K.query(m).faceIds()[0];
const d = await K.offset(m, { mode: 'push', faceIds: [face], distance: 1 }, { dryRun: true });
console.log('after a push dry run (ok ' + d.ok + '):  ', snap());
const d2 = await K.offset(m, { mode: 'inset', faceIds: [face], distance: 0.5 }, { dryRun: true });
console.log('after an inset dry run (ok ' + d2.ok + '):', snap());
const plan = K.planTransform(m, { entityIds: [face], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }, { bend: 'fold' });
console.log('after planTransform (' + (plan?.ok ?? typeof plan) + '):      ', snap());
K.tessellate(m).frame(() => {});
console.log('after tessellate().frame():    ', snap());
K.saveModel(m);
console.log('after saveModel:               ', snap());
m.clone();
console.log('after clone():                 ', snap());
console.log('redo returns', K.redo(m), '->', snap());
// a refused verb between undo and redo
K.undo(m);
const bad = await K.offset(m, { mode: 'push', faceIds: [face], distance: 0 });
console.log('after a refused verb (ok ' + bad.ok + '): ', snap(), '| redo returns', K.redo(m), '->', snap());
