// If a face color is stored in the kernel (here injected through the saved document, since no verb sets it),
// does the kernel carry it through Booleans, pushes, clone and STEP export?
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { writeStep } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel-step/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
async function colored(x0, x1, color) {
    const m = new K.Model(); await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, 0, x1, 2, 0) }, height: 2 });
    if (!color) return m;
    const doc = JSON.parse(JSON.stringify(K.saveModel(m))); for (const f of doc.mesh.faces) f.color = color;
    return K.loadModel(doc, { tolerances: 'keep' }).model;
}
const colors = (m) => { const q = K.query(m), o = {}; for (const f of q.faceIds()) { const c = q.face(f).color || 'none'; o[c] = (o[c] || 0) + 1; } return JSON.stringify(o); };
let a = await colored(0, 2, null), b = await colored(1, 3, '#00ff00');
let r = await K.unite(a, { other: b }); console.log('unite(unpainted, painted other):', r.ok, colors(a));
a = await colored(0, 2, '#ff0000'); b = await colored(1, 3, '#00ff00');
r = await K.subtract(a, { other: b }); console.log('subtract(red, green other):', r.ok, colors(a));
a = await colored(0, 2, '#ff0000'); b = await colored(10, 12, '#00ff00');
r = await K.unite(a, { other: b }); console.log('unite(red, disjoint green):', r.ok, colors(a));
a = await colored(0, 2, '#ff0000'); { const q = K.query(a); const top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
  const w = await K.draw.rectangle(a, { corners: rect(0.5, 0.5, 1.5, 1.5, 2) }); console.log('rectangle on a red top:', w.ok, colors(a));
  const p = await K.offset(a, { mode: 'push', faceIds: [w.created.faces[0]], distance: 1 }); console.log('push it up 1 (new side faces):', p.ok, colors(a));
  console.log('clone keeps colors:', colors(a.clone()));
  K.undo(a); console.log('after undo of the push:', colors(a)); }
const step = writeStep([{ model: a }], { name: 'x', timestamp: new Date(0) });
console.log('STEP text mentions colour entities:', /COLOUR_RGB/.test(step.text), '| STYLED_ITEM count:', (step.text.match(/STYLED_ITEM/g) || []).length, '| ledger entries:', step.ledger.length, JSON.stringify(step.ledger[0] || null).slice(0, 200));
const plain = writeStep([{ model: await colored(0, 2, null), matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] }], { timestamp: new Date(0) });
console.log('writeStep with a matrix on the placed model: ok', plain.ok, '| STYLED_ITEM count:', (plain.text.match(/STYLED_ITEM/g) || []).length, '| text bytes', plain.text.length, '| mentions 5.', /5\./.test(plain.text));
