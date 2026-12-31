// D010 measurement 1: what the kernel reports about ids across common edits.
// Run: node lineage.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })

const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
const sizes = (r) => ({
  created: { v: r.created.vertices.length, h: r.created.halfEdges.length, f: r.created.faces.length },
  removed: { v: r.removed.vertices.length, h: r.removed.halfEdges.length, f: r.removed.faces.length },
  became: { faces: r.became.faces.length, halfEdges: r.became.halfEdges.length, bodies: r.became.bodies.length },
  becameBytes: JSON.stringify(r.became).length,
})
const kinds = (lines) => lines.reduce((a, l) => ((a[l.kind] = (a[l.kind] || 0) + 1), a), {})

async function box(model, x0, y0, w, d, h) {
  const r = must(await K.draw.rectangle(model, { corners: [[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0, y0 + d, 0]] }), 'rect')
  const f = r.created.faces[0]
  must(await K.offset(model, { mode: 'push', faceIds: [f], distance: h }), 'push')
}
const topFace = (m) => q(m).faceIds().map((id) => q(m).face(id)).filter((f) => f.normal && f.normal[2] > 0.9).sort((a, b) => b.area - a.area)[0]

const out = {}
// ---- 1. one box: push, split by a line, move a face, undo ----
{
  const m = new K.Model()
  await box(m, 0, 0, 4, 3, 2)
  const v0 = new Set(q(m).vertexIds())
  out.sampleIds = { vertex: [...v0].slice(0, 3), face: q(m).faceIds().slice(0, 2), edge: q(m).edgeIds().slice(0, 2) }
  const top = topFace(m)
  const r1 = must(await K.offset(m, { mode: 'push', faceIds: [top.id], distance: 1 }), 'push top')
  const v1 = new Set(q(m).vertexIds())
  out.pushTop = { ...sizes(r1), faceKinds: kinds(r1.became.faces), heKinds: kinds(r1.became.halfEdges), verticesBefore: v0.size, survived: [...v0].filter((v) => v1.has(v)).length }
  // split the top with a line between midpoints of two opposite edges
  const t = topFace(m)
  const P = t.outline.map((v) => q(m).position(v))
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  const r2 = must(await K.draw.line(m, { points: [mid(P[0], P[1]), mid(P[2], P[3])], closed: false }), 'split line')
  const v2 = new Set(q(m).vertexIds())
  out.splitTop = { ...sizes(r2), faceKinds: kinds(r2.became.faces), heKinds: kinds(r2.became.halfEdges), verticesBefore: v1.size, survived: [...v1].filter((v) => v2.has(v)).length, faceLines: r2.became.faces }
  // move one half of the top up (fold)
  const halves = q(m).faceIds().map((id) => q(m).face(id)).filter((f) => f.normal && f.normal[2] > 0.9)
  const r3 = must(await K.transformEntities(m, { entityIds: [halves[0].id], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 1] } }, { bend: 'fold' }), 'move half')
  const v3 = new Set(q(m).vertexIds())
  out.moveHalf = { ...sizes(r3), faceKinds: kinds(r3.became.faces), verticesBefore: v2.size, survived: [...v2].filter((v) => v3.has(v)).length }
  // undo all three, check ids come back
  K.undo(m); K.undo(m); K.undo(m)
  const vu = new Set(q(m).vertexIds())
  out.afterUndo3 = { sameVertexIdsAsStart: vu.size === v0.size && [...v0].every((v) => vu.has(v)) }
  // a new edit after undo must not reuse the undone ids
  const undone = new Set([...v1, ...v2, ...v3].filter((v) => !v0.has(v)))
  const r4 = must(await K.offset(m, { mode: 'push', faceIds: [topFace(m).id], distance: 0.25 }), 'push again')
  out.idsAfterUndo = { undoneIds: undone.size, reused: r4.created.vertices.filter((v) => undone.has(v)).length + r4.created.faces.filter((v) => undone.has(v)).length }
}
// ---- 2. boolean: window cut through a wall; which vertices of the wall survive ----
{
  const a = new K.Model(), b = new K.Model()
  await box(a, 0, 0, 6, 0.3, 3)
  await box(b, 2, -1, 1, 3, 1); must(await K.move(b, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }), 'lift')
  const va = new Set(q(a).vertexIds()), fa = new Set(q(a).faceIds())
  const r = must(await K.subtract(a, { other: b }), 'subtract')
  const v2 = new Set(q(a).vertexIds()), f2 = new Set(q(a).faceIds())
  out.subtract = { ...sizes(r), faceKinds: kinds(r.became.faces), fromOtherLines: r.became.faces.filter((l) => l.fromOther && l.fromOther.length).length,
    verticesBefore: va.size, verticesSurvived: [...va].filter((v) => v2.has(v)).length, facesBefore: fa.size, facesSurvived: [...fa].filter((f) => f2.has(f)).length, facesAfter: f2.size,
    createdFacesWithoutLine: r.created.faces.filter((f) => !r.became.faces.some((l) => l.face === f)).length }
  const bf = new Set(q(b).faceIds())
  out.subtract.createdFacesThatAreOtherIds = r.created.faces.filter((f) => bf.has(f)).length
}
// ---- 3. union of two boxes that overlap ----
{
  const a = new K.Model(), b = new K.Model()
  await box(a, 0, 0, 2, 2, 2); await box(b, 1, 1, 2, 2, 2)
  const va = new Set(q(a).vertexIds()), bf = new Set(q(b).faceIds())
  const r = must(await K.unite(a, { other: b }), 'unite')
  const v2 = new Set(q(a).vertexIds())
  out.unite = { ...sizes(r), faceKinds: kinds(r.became.faces), fromOtherLines: r.became.faces.filter((l) => l.fromOther && l.fromOther.length).length,
    verticesBefore: va.size, verticesSurvived: [...va].filter((v) => v2.has(v)).length,
    facesAfter: q(a).faceIds().length, facesAfterThatKeepOtherId: q(a).faceIds().filter((f) => bf.has(f)).length,
    createdFacesWithoutLine: r.created.faces.filter((f) => !r.became.faces.some((l) => l.face === f)).length }
}
// ---- 4. erase an edge between two coplanar faces (merge) ----
{
  const m = new K.Model()
  await box(m, 0, 0, 4, 3, 2)
  const t = topFace(m); const P = t.outline.map((v) => q(m).position(v))
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  const r0 = must(await K.draw.line(m, { points: [mid(P[0], P[1]), mid(P[2], P[3])], closed: false }), 'split')
  const newEdge = q(m).edgeIdOf(r0.created.halfEdges[r0.created.halfEdges.length - 1])
  const vb = new Set(q(m).vertexIds())
  const inner = q(m).edgeIds().filter((e) => { const E = q(m).edge(e); const fs = E.faceIds.map((f) => q(m).face(f)); return fs.length === 2 && fs.every((f) => f.normal && f.normal[2] > 0.9) })
  const r = must(await K.erase(m, { entityIds: inner }), 'erase inner edge')
  const v2 = new Set(q(m).vertexIds())
  out.eraseInnerEdge = { ...sizes(r), faceKinds: kinds(r.became.faces), heKinds: kinds(r.became.halfEdges), verticesBefore: vb.size, survived: [...vb].filter((v) => v2.has(v)).length, faceLines: r.became.faces, newEdge: !!newEdge }
}
// ---- 5. lineage size per push in a 2,400-face model ----
{
  const m = new K.Model()
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) await box(m, i * 3, j * 3, 2, 2, 2)
  const top = topFace(m)
  const r = must(await K.offset(m, { mode: 'push', faceIds: [top.id], distance: 0.5 }), 'push')
  out.pushIn2400 = { faces: q(m).counts().faceCount, ...sizes(r) }
}
console.log(JSON.stringify(out, null, 1))
