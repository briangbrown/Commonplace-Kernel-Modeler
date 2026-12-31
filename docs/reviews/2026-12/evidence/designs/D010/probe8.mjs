// D010 measurement 1b: when an edit removes a vertex id, is the vertex gone, or does a new id sit at the same point?
// Run: node probe8.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
const rect = (m, x0, y0, w, d, z = 0) => K.draw.rectangle(m, { corners: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + d, z], [x0, y0 + d, z]] })
async function box(m, x0, y0, z0, w, d, h) { const r = must(await rect(m, x0, y0, w, d, z0), 'rect'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push') }
const key = (p) => p.map((x) => x.toFixed(6)).join(',')
const snap = (m) => new Map(q(m).vertexIds().map((id) => [id, key(q(m).position(id))]))
function report(name, before, after) {
  const gone = [...before.keys()].filter((id) => !after.has(id))
  const moved = [...before.keys()].filter((id) => after.has(id) && after.get(id) !== before.get(id))
  const pointsAfter = new Map([...after].map(([id, p]) => [p, id]))
  const renumbered = gone.filter((id) => pointsAfter.has(before.get(id)))
  console.log(JSON.stringify({ edit: name, before: before.size, after: after.size, idsGone: gone.length, goneButPointStillAVertex: renumbered.length, keptIdsThatMoved: moved.length }))
}
// 1. erase the dividing edge of a divided top
{ const m = new K.Model(); await box(m, 0, 0, 0, 4, 3, 2)
  must(await K.draw.line(m, { points: [[2, 0, 2], [2, 3, 2]], closed: false }), 'divide')
  const b = snap(m)
  const inner = q(m).edgeIds().filter((e) => { const E = q(m).edge(e); const fs = E.faceIds.map((f) => q(m).face(f)); return fs.length === 2 && fs.every((f) => f.normal && f.normal[2] > 0.9) })
  must(await K.erase(m, { entityIds: inner }), 'erase')
  report('erase the dividing edge', b, snap(m)) }
// 2. unite two overlapping boxes from different models
{ const a = new K.Model(), o = new K.Model(); await box(a, 0, 0, 0, 2, 2, 2); await box(o, 1, 1, 1, 2, 2, 2)
  const b = snap(a); must(await K.unite(a, { other: o }), 'unite'); report('unite two overlapping boxes', b, snap(a)) }
// 3. unite a box with a moved clone of itself
{ const a = new K.Model(); await box(a, 0, 0, 0, 2, 2, 2); const o = a.clone()
  must(await K.move(o, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1] } }), 'move clone')
  const b = snap(a); must(await K.unite(a, { other: o }), 'unite'); report('unite with a moved clone', b, snap(a)) }
// 4. subtract a window
{ const a = new K.Model(), o = new K.Model(); await box(a, 0, 0, 0, 6, 0.3, 3); await box(o, 2, -1, 1, 1, 3, 1)
  const b = snap(a); must(await K.subtract(a, { other: o }), 'subtract'); report('subtract a window', b, snap(a)) }
