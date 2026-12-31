// D010 measurement 4: ids when the two operands of a Boolean share ids (a clone), ids across a
// whole-model stretch, and the cost of stretching a whole 2,400-face model.
// Run: node probe2.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
async function box(model, x0, y0, w, d, h) {
  const r = must(await K.draw.rectangle(model, { corners: [[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0, y0 + d, 0]] }), 'rect')
  must(await K.offset(model, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push')
}
const kinds = (lines) => lines.reduce((a, l) => ((a[l.kind] = (a[l.kind] || 0) + 1), a), {})
const out = {}

// ---- 1. unite a box with a moved clone of itself: every id of the other clashes ----
{
  const a = new K.Model(); await box(a, 0, 0, 2, 2, 2)
  const b = a.clone()
  must(await K.move(b, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1] } }), 'move clone')
  const fa = new Set(q(a).faceIds()), fb = new Set(q(b).faceIds()), va = new Set(q(a).vertexIds())
  const shared = [...fb].filter((f) => fa.has(f)).length
  const r = must(await K.unite(a, { other: b }), 'unite clone')
  const after = q(a).faceIds()
  const lineOf = new Map(r.became.faces.map((l) => [l.face, l]))
  out.uniteClone = {
    faceIdsSharedBefore: shared, facesAfter: after.length,
    facesAfterWithOldId: after.filter((f) => fa.has(f)).length,
    facesAfterWithNewId: after.filter((f) => !fa.has(f)).length,
    newIdFacesWithLine: after.filter((f) => !fa.has(f) && lineOf.has(f)).length,
    newIdFacesWithFromOther: after.filter((f) => !fa.has(f) && lineOf.get(f)?.fromOther?.length).length,
    faceKinds: kinds(r.became.faces), linesWithFromOther: r.became.faces.filter((l) => l.fromOther?.length).length,
    createdFaces: r.created.faces.length, createdWithoutLine: r.created.faces.filter((f) => !lineOf.has(f)).length,
    verticesBefore: va.size, verticesSurvived: [...va].filter((v) => q(a).vertexIds().includes(v)).length,
    sampleLines: r.became.faces.slice(0, 4),
  }
}
// ---- 2. ids across a whole-model stretch of one box, and of a wall with a window ----
{
  const m = new K.Model(); await box(m, 0, 0, 4, 3, 2)
  const f0 = q(m).faceIds(), e0 = q(m).edgeIds(), v0 = q(m).vertexIds()
  const r = must(await K.transformEntities(m, { entityIds: f0, matrix: { elements: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold', imprint: false }), 'stretch')
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
  out.stretchIds = { facesSame: same(f0, q(m).faceIds()), edgesSame: same(e0, q(m).edgeIds()), verticesSame: same(v0, q(m).vertexIds()), faceKinds: kinds(r.became.faces), created: r.created.faces.length, removed: r.removed.faces.length }
}
// ---- 3. cost of stretching every face of a 2,400-face model (400 boxes) ----
{
  const m = new K.Model()
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) await box(m, i * 3, j * 3, 2, 2, 2)
  const ids = q(m).faceIds()
  const v0 = q(m).massProperties()?.volume
  const times = []
  for (const [name, elements] of [['stretchY2', [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]], ['uniform2', [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]]]) {
    const t0 = performance.now()
    const r = await K.transformEntities(m, { entityIds: ids, matrix: { elements } }, { bend: 'fold', imprint: false })
    const ms = performance.now() - t0
    times.push({ map: name, ok: r.ok, code: r.ok ? '' : r.error.code, ms: +ms.toFixed(0), faceLines: r.ok ? r.became.faces.length : null, becameBytes: r.ok ? JSON.stringify(r.became).length : null })
    if (r.ok) K.undo(m)
  }
  out.stretch2400 = { faces: ids.length, volume: v0, times }
}
for (const k of Object.keys(out)) console.log(k + ': ' + JSON.stringify(out[k]))
