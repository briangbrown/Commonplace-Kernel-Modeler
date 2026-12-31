// The cost of moving a whole model with `move`, against `transformEntities`; the same boxes as far.mjs.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'abcdefghijkl' })
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code}`); return r }
const q = (m) => K.query(m), vol = (m) => q(m).massProperties()?.volume
const rect = (m, x, y, w, d, z = 0) => K.draw.rectangle(m, { corners: [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]] })
async function box(m, x, y, w, d, h) { const r = must(await rect(m, x, y, w, d), 'rect'); return must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push') }
const T = (x, y, z) => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] })
const ids = (m) => [q(m).faceIds().sort().join(), q(m).edgeIds().sort().join()].join('|')
for (const [boxes, F] of [[100, 5e4], [400, 5e4], [100, 5.2e6]]) {
  const m = new K.Model(), n = Math.sqrt(boxes); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) await box(m, F + i * 3, F + j * 3, 2, 2, 2)
  const v0 = vol(m), i0 = ids(m), t1 = []
  for (let k = 0; k < 5; k++) { const s = k % 2 ? 1 : -1, t = performance.now(); must(await K.move(m, { matrix: T(s * F, s * F, 0) }), 'move'); t1.push(+(performance.now() - t).toFixed(0)) }
  const u = K.undo(m)
  console.log(boxes * 6, 'faces from', F, '; move ms', t1.join(' '), '; face and edge ids kept', ids(m) === i0, '; volume change', (vol(m) - v0).toExponential(1), '; problems', K.validate(m).problems.length, '; undo', JSON.stringify(u)?.slice(0, 60))
}
{ // a wall with a round hole, a curved surface
  const F = 5e4, m = new K.Model(); await box(m, F, F, 6, 0.2, 3); const b = new K.Model()
  const c = must(await K.draw.circle(b, { center: [F + 4, F - 1, 1.5], radius: 0.4, normal: [0, 1, 0] }), 'circle')
  must(await K.offset(b, { mode: 'push', faceIds: [c.created.faces[0]], distance: 3 * Math.sign(q(b).face(c.created.faces[0]).normal[1]) }), 'p')
  must(await K.subtract(m, { other: b }), 'cut'); const v = vol(m), i = ids(m); must(await K.move(m, { matrix: T(-F, -F, 0) }), 'move')
  console.log('round hole: ids kept', ids(m) === i, 'volume change', (vol(m) - v).toExponential(1), 'problems', K.validate(m).problems.length)
}
