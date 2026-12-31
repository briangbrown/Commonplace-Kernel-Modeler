// The kernel and single-precision display as a model moves away from the origin, and the cost of moving a model back.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'abcdefghijkl' })
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code}`); return r }
const q = (m) => K.query(m), vol = (m) => q(m).massProperties()?.volume
const rect = (m, x, y, w, d, z = 0) => K.draw.rectangle(m, { corners: [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]] })
async function box(m, x, y, w, d, h) { const r = must(await rect(m, x, y, w, d), 'rect'); return must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push') }
const T = (x, y, z) => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] })
console.log('distance | rect+push | window drawn and pushed through | cut by a cylinder | volume error m3 | largest display error mm | spacing mm')
for (const D of [0, 1e3, 1e4, 1e5, 1e6, 5.2e6]) {
  const out = [D]
  try {
    const m = new K.Model(); await box(m, D, D, 6, 0.2, 3); out.push('ok')
    // window on the wall's outer face, pushed through
    try {
      const r = must(await K.draw.rectangle(m, { corners: [[D + 1, D, 1], [D + 2, D, 1], [D + 2, D, 2], [D + 1, D, 2]] }), 'win')
      const f = r.created.faces[0] ?? q(m).faceIds().find((id) => Math.abs(q(m).face(id).area - 1) < 1e-3)
      must(await K.offset(m, { mode: 'push', faceIds: [f], distance: -0.2 }), 'through'); out.push('ok')
    } catch (e) { out.push(e.message) }
    let cut = 0
    try {
      const b = new K.Model(); const c = must(await K.draw.circle(b, { center: [D + 4, D - 1, 1.5], radius: 0.4, normal: [0, 1, 0] }), 'circle')
      const n = q(b).face(c.created.faces[0]).normal[1]
      must(await K.offset(b, { mode: 'push', faceIds: [c.created.faces[0]], distance: 3 * Math.sign(n) }), 'push')
      must(await K.subtract(m, { other: b }), 'cut'); cut = Math.PI * 0.16 * 0.2; out.push('ok')
    } catch (e) { out.push(e.message) }
    out.push(Math.abs(vol(m) - (3.6 - 0.2 - cut)).toExponential(1))
    const frame = K.tessellate(m).frame({ curvature: false, faceDebug: false }); let err = 0
    const xs = [D, D + 6, D + 1, D + 2], ys = [D, D + 0.2]
    for (const f of frame.faces) for (let i = 0; i < f.triangleVertexCount * 3; i += 3) err = Math.max(err, Math.min(...ys.map((y) => Math.abs(y - f.positions[i + 1]))))
    out.push((err * 1000).toFixed(4), ((2 ** Math.floor(Math.log2(Math.max(D, 1))) * 2 ** -23) * 1000).toFixed(4))
  } catch (e) { out.push(e.message) }
  console.log(out.join(' | '))
}
for (const boxes of [100, 400]) {
  const m = new K.Model(), F = 5e4
  const n = Math.sqrt(boxes); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) await box(m, F + i * 3, F + j * 3, 2, 2, 2)
  const v0 = vol(m), ids0 = q(m).faceIds().sort().join()
  const times = []
  for (let k = 0; k < 5; k++) { const s = k % 2 ? 1 : -1; const t = performance.now(); must(await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: T(s * F, s * F, 0) }, { bend: 'fold', imprint: false }), 'move'); times.push(+(performance.now() - t).toFixed(0)) }
  console.log('move whole model back', boxes * 6, 'faces; ms', times.join(' '), '; ids kept', q(m).faceIds().sort().join() === ids0, '; volume change', (vol(m) - v0).toExponential(1), '; problems', K.validate(m).problems.length)
}
