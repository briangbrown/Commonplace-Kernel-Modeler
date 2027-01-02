// D010 measurement 9: what the kernel says when two faces merge, and which id stays. Run: PLUMBLINE=<application> node merged-faces.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r?.ok) throw new Error(`${what} refused: ${r?.error?.code}`); return r }
const q = (m) => K.query(m), tops = (m) => q(m).faceIds().filter((id) => q(m).face(id).normal?.[2] > 0.9)
async function box(x, w) {
  const m = new K.Model(), r = must(await K.draw.rectangle(m, { corners: [[x, 0, 0], [x + w, 0, 0], [x + w, 3, 0], [x, 3, 0]] }), 'rectangle')
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 }), 'push'); return m
}
for (const at of [0.5, 2, 3.5]) { // a 4 by 3 by 2 box with a line across its top
  const m = await box(0, 4); must(await K.draw.line(m, { points: [[at, 0, 2], [at, 3, 2]], closed: false }), 'line')
  const halves = tops(m).map((id) => `${id} ${q(m).face(id).area.toFixed(1)} m2`), line = q(m).edgeIds().find((id) => { const p = q(m).edgePointAt(id, 0.5); return Math.hypot(p[0] - at, p[1] - 1.5, p[2] - 2) < 1e-6 })
  const r = must(await K.erase(m, { entityIds: [line] }), 'erase'); console.log('line at', at, '|', halves.join(', '), '| stays', tops(m).join(), '| became', JSON.stringify(r.became.faces))
}
const a = await box(0, 4), b = await box(4, 6), r = must(await K.unite(a, { other: b }), 'unite')
console.log('two boxes joined | merged lines', r.became.faces.filter((f) => f.kind === 'merged').length, '| first', JSON.stringify(r.became.faces.find((f) => f.kind === 'merged')))
