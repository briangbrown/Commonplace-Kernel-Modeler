// D010 measurement 4c: a stretch the kernel refuses as `no-change`, applied as a stretch with a shift and a shift back.
// Run: node probe5.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m)
for (const [name, lin] of [['stretch 2 along Y', [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0]], ['shear of X by Y', [1, 0, 0, 0, 0.5, 1, 0, 0, 0, 0, 1, 0]]]) {
  const m = new K.Model()
  const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }), 'circle')
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 3 }), 'push')
  const v0 = q(m).massProperties().volume
  const ids0 = JSON.stringify([q(m).faceIds(), q(m).edgeIds(), q(m).vertexIds()])
  const direct = await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: { elements: [...lin, 0, 0, 0, 1] } }, { bend: 'fold', imprint: false })
  const a = await K.transformEntities(m, { entityIds: q(m).faceIds(), matrix: { elements: [...lin, 0, 5, 0, 1] } }, { bend: 'fold', imprint: false })
  let b = null
  if (a.ok) b = await K.move(m, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -5, 0, 1] } })
  console.log(JSON.stringify({ map: name, direct: direct.ok ? 'ok' : direct.error.code, shifted: a.ok ? 'ok' : a.error.code, back: b ? (b.ok ? 'ok' : b.error.code) : null,
    volumeRatio: a.ok && b?.ok ? +(q(m).massProperties().volume / v0).toFixed(6) : null, problems: a.ok ? K.validate(m).problems.length : null,
    vertices: q(m).vertexIds().map((v) => q(m).position(v).map((x) => +x.toFixed(6))), idsKept: JSON.stringify([q(m).faceIds(), q(m).edgeIds(), q(m).vertexIds()]) === ids0 }))
}
