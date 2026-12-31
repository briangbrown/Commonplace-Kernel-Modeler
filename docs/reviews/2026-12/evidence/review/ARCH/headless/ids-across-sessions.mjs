// The same edits in two separate processes: are the entity ids the same? (A replayed operation log needs them to be.)
const { K } = await import(process.env.PLUMBLINE + '/vendor.js');
await K.loadKernel?.();
const m = new K.Model();
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]] });
const p = await K.offset(m, { mode: 'push', faceIds: r.created.faces, distance: 2 });
const q = K.query(m);
const saved = K.saveModel(m), again = K.loadModel(saved, { tolerances: 'keep' });
console.log(JSON.stringify({ firstFace: r.created.faces[0], faceIds: q.faceIds().slice(0, 3), sameIdsAfterSaveAndLoad: JSON.stringify(K.query(again.model).faceIds()) === JSON.stringify(q.faceIds()) }));
