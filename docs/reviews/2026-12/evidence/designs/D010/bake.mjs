// D010 measurement 3: can the kernel apply a stretch, a uniform scale, a shear or a mirror to a whole model?
// This is what "apply the stretch to geometry" needs. Run: node bake.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
const rect = (m, x0, y0, w, d, z = 0) => K.draw.rectangle(m, { corners: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + d, z], [x0, y0 + d, z]] })
async function box(m, x0, y0, w, d, h) { const r = must(await rect(m, x0, y0, w, d), 'rect'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push') }

const shapes = {
  async box() { const m = new K.Model(); await box(m, 0, 0, 4, 3, 2); return m },
  async cylinder() { const m = new K.Model(); const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }), 'circle'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push'); return m },
  async wallWithWindow() {
    const a = new K.Model(), b = new K.Model(); await box(a, 0, 0, 6, 0.3, 3); await box(b, 2, -1, 1, 3, 1)
    must(await K.move(b, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }), 'lift'); must(await K.subtract(a, { other: b }), 'subtract'); return a
  },
  async roomRing() { // ring pushed up: walls of a room, an open top
    const m = new K.Model(); const r = must(await rect(m, 0, 0, 6, 4), 'rect'); const f = r.created.faces[0]
    const i = must(await K.offset(m, { mode: 'inset', faceIds: [f], distance: 0.2 }), 'inset'); return m
  },
  async sheetAndWire() { const m = new K.Model(); must(await rect(m, 0, 0, 2, 2), 'rect'); must(await K.draw.line(m, { points: [[5, 5, 0], [6, 5, 1]], closed: false }), 'wire'); return m },
  async boxWithRoundHole() {
    const a = new K.Model(), b = new K.Model(); await box(a, 0, 0, 4, 4, 1)
    const r = must(await K.draw.circle(b, { center: [2, 2, -1], radius: 0.5, normal: [0, 0, 1] }), 'circle'); must(await K.offset(b, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push')
    must(await K.subtract(a, { other: b }), 'subtract'); return a
  },
}
const maps = {
  uniform2: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
  stretchY2: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  stretchOblique: (() => { // stretch 2x along the direction (1,1,0)/sqrt2: a symmetric matrix that is not axis-aligned
    const a = 1.5, b = 0.5; return [a, b, 0, 0, b, a, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] })(),
  shearXY: [1, 0, 0, 0, 0.5, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mirrorX: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
}
const det3 = (e) => e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5])
const vol = (m) => { try { return K.query(m).massProperties()?.volume ?? null } catch { return null } }
const rows = []
for (const [sname, make] of Object.entries(shapes)) {
  for (const [mname, elements] of Object.entries(maps)) {
    const m = await make()
    const ids = [...q(m).faceIds(), ...q(m).edgeIds().filter((id) => q(m).edge(id)?.wire)]
    const v0 = vol(m), f0 = q(m).counts().faceCount
    const t0 = performance.now()
    const r = await K.transformEntities(m, { entityIds: ids, matrix: { elements } }, { bend: 'fold', imprint: false })
    const ms = performance.now() - t0
    const problems = r.ok ? K.validate(m).problems.length : null
    const v1 = r.ok ? vol(m) : null
    rows.push({ shape: sname, map: mname, ok: r.ok, code: r.ok ? '' : r.error.code, faces: f0, facesAfter: r.ok ? q(m).counts().faceCount : null,
      volumeRatio: r.ok && v0 ? +(v1 / v0).toFixed(6) : null, expectedRatio: Math.abs(det3(elements)), problems, ms: +ms.toFixed(1),
      notices: r.notices?.map((n) => n.code).join(',') || '' })
  }
}
for (const r of rows) console.log(JSON.stringify(r))
