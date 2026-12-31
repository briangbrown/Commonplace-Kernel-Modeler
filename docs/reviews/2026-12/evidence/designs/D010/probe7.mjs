// D010 measurement 4d: do the 22 accepted whole-model maps of bake.mjs keep every id? And are ids the same in two runs under one writer?
// Run: node probe7.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code}`); return r }
const q = (m) => K.query(m)
const rect = (m, x0, y0, w, d, z = 0) => K.draw.rectangle(m, { corners: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + d, z], [x0, y0 + d, z]] })
async function box(m, x0, y0, w, d, h) { const r = must(await rect(m, x0, y0, w, d), 'rect'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push') }
const shapes = {
  async box() { const m = new K.Model(); await box(m, 0, 0, 4, 3, 2); return m },
  async cylinder() { const m = new K.Model(); const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }), 'circle'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push'); return m },
  async wallWithWindow() { const a = new K.Model(), b = new K.Model(); await box(a, 0, 0, 6, 0.3, 3); await box(b, 2, -1, 1, 3, 1)
    must(await K.move(b, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }), 'lift'); must(await K.subtract(a, { other: b }), 'subtract'); return a },
  async roomRing() { const m = new K.Model(); const r = must(await rect(m, 0, 0, 6, 4), 'rect'); must(await K.offset(m, { mode: 'inset', faceIds: [r.created.faces[0]], distance: 0.2 }), 'inset'); return m },
  async sheetAndWire() { const m = new K.Model(); must(await rect(m, 0, 0, 2, 2), 'rect'); must(await K.draw.line(m, { points: [[5, 5, 0], [6, 5, 1]], closed: false }), 'wire'); return m },
  async boxWithRoundHole() { const a = new K.Model(), b = new K.Model(); await box(a, 0, 0, 4, 4, 1)
    const r = must(await K.draw.circle(b, { center: [2, 2, -1], radius: 0.5, normal: [0, 0, 1] }), 'circle'); must(await K.offset(b, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push')
    must(await K.subtract(a, { other: b }), 'subtract'); return a },
}
const maps = { uniform2: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1], stretchY2: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  stretchOblique: [1.5, 0.5, 0, 0, 0.5, 1.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], shearXY: [1, 0, 0, 0, 0.5, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }
const idsOf = (m) => JSON.stringify([q(m).faceIds().slice().sort(), q(m).edgeIds().slice().sort(), q(m).vertexIds().slice().sort()])
let accepted = 0, kept = 0, firstIds = null
for (const [sname, make] of Object.entries(shapes)) for (const [mname, elements] of Object.entries(maps)) {
  const m = await make(); if (!firstIds) firstIds = idsOf(m)
  const before = idsOf(m)
  const ids = [...q(m).faceIds(), ...q(m).edgeIds().filter((id) => q(m).edge(id)?.wire)]
  const r = await K.transformEntities(m, { entityIds: ids, matrix: { elements } }, { bend: 'fold', imprint: false })
  if (!r.ok) { console.log('refused', sname, mname, r.error.code); continue }
  accepted++
  const n = (x) => (x?.faces?.length ?? 0) + (x?.vertices?.length ?? 0) + (x?.halfEdges?.length ?? 0)
  const same = idsOf(m) === before && n(r.created) === 0 && n(r.removed) === 0
  if (same) kept++; else console.log('ids changed', sname, mname, JSON.stringify(r.created), JSON.stringify(r.removed))
}
console.log(JSON.stringify({ accepted, keptEveryId: kept }))
// a digest of the first shape's ids, to compare between two runs of this script
const { createHash } = await import('node:crypto')
console.log('first shape ids digest', createHash('sha256').update(firstIds).digest('hex').slice(0, 16), firstIds.slice(0, 60))
