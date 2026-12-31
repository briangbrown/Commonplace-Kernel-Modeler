// D010 measurement 4b: where the vertices of the pushed-circle cylinder lie, and the kinds of the lines a whole-model stretch reports.
// Run: node probe4.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
const kinds = (lines) => lines.reduce((a, l) => ((a[l.kind] = (a[l.kind] || 0) + 1), a), {})
{
  const m = new K.Model()
  const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }), 'circle')
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push')
  console.log('cylinder vertices: ' + JSON.stringify(q(m).vertexIds().map((v) => q(m).position(v).map((x) => +x.toFixed(6)))))
  // the same cylinder, turned a quarter about Z first so that its vertices leave the plane Y = 0
  must(await K.move(m, { matrix: { elements: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }), 'turn')
  console.log('turned vertices: ' + JSON.stringify(q(m).vertexIds().map((v) => q(m).position(v).map((x) => +x.toFixed(6)))))
  const v0 = q(m).massProperties()?.volume
  const s = await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: { elements: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold', imprint: false })
  console.log('turned cylinder, stretch 2 along Y: ' + JSON.stringify({ ok: s.ok, code: s.ok ? '' : s.error.code, volumeRatio: s.ok ? +(q(m).massProperties().volume / v0).toFixed(6) : null, problems: s.ok ? K.validate(m).problems.length : null }))
}
{
  const m = new K.Model()
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
    const x = i * 3, y = j * 3
    const r = must(await K.draw.rectangle(m, { corners: [[x, y, 0], [x + 2, y, 0], [x + 2, y + 2, 0], [x, y + 2, 0]] }), 'rect')
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 }), 'push')
  }
  const t0 = performance.now()
  const r = must(await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: { elements: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold', imprint: false }), 'stretch')
  console.log('2400 stretch: ' + JSON.stringify({ ms: +(performance.now() - t0).toFixed(0), created: [r.created.vertices.length, r.created.halfEdges.length, r.created.faces.length], removed: [r.removed.vertices.length, r.removed.halfEdges.length, r.removed.faces.length], faceKinds: kinds(r.became.faces), halfEdgeLines: r.became.halfEdges.length, bytes: JSON.stringify(r.became).length }))
  const t1 = performance.now(); const u = K.undo(m); console.log('undo of it: ' + JSON.stringify({ returned: u, ms: +(performance.now() - t1).toFixed(1) }))
}
