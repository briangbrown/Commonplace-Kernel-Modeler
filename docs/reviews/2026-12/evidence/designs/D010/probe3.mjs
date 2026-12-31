// D010 measurement 5: does undo give back exactly the content the model had, and redo the content after the edit?
// Compares the bare `mesh` payload of saveModel as JSON text. Run: node probe3.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
const text = (m) => JSON.stringify(K.saveModel(m).mesh)
async function box(model, x0, y0, w, d, h) {
  const r = must(await K.draw.rectangle(model, { corners: [[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0, y0 + d, 0]] }), 'rect')
  must(await K.offset(model, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push')
}
const top = (m) => q(m).faceIds().map((id) => q(m).face(id)).filter((f) => f.normal && f.normal[2] > 0.9).sort((a, b) => b.area - a.area)[0]
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const edits = {
  push: async (m) => must(await K.offset(m, { mode: 'push', faceIds: [top(m).id], distance: 1 }), 'push'),
  split: async (m) => { const t = top(m), P = t.outline.map((v) => q(m).position(v)); return must(await K.draw.line(m, { points: [mid(P[0], P[1]), mid(P[2], P[3])], closed: false }), 'line') },
  subtract: async (m) => { const b = new K.Model(); await box(b, 1, -1, 1, 5, 1); must(await K.move(b, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 1] } }), 'lift'); return must(await K.subtract(m, { other: b }), 'subtract') },
  stretch: async (m) => must(await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: { elements: [1.5, 0.5, 0, 0, 0.5, 1.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold', imprint: false }), 'stretch'),
}
for (const [name, edit] of Object.entries(edits)) {
  for (const loaded of [false, true]) {
    let m = new K.Model(); await box(m, 0, 0, 4, 3, 2)
    if (loaded) m = must(K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }), 'load').model
    const before = text(m)
    await edit(m)
    const after = text(m)
    const u = K.undo(m); const afterUndo = text(m)
    const r = K.redo(m); const afterRedo = text(m)
    console.log(JSON.stringify({ edit: name, loadedModel: loaded, changed: before !== after, undoReturned: u, undoEqualsBefore: afterUndo === before, redoReturned: r, redoEqualsAfter: afterRedo === after, bytes: after.length }))
  }
}
