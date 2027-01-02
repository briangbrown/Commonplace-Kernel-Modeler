// D010 measurement 7: an edit in a stretched copy. Stretch the definition, edit, take the stretch back.
// Run: PLUMBLINE=<application> node stretched-edit.mjs there | edits | turns | untouched | undo | time [boxes,...]
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'probe' })
const must = (r, what) => { if (!r?.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r }
const q = (m) => K.query(m), vol = (m) => q(m).massProperties()?.volume
const push = (m, face, distance) => K.offset(m, { mode: 'push', faceIds: [face], distance })
const faceAt = (m, test) => q(m).faceIds().find((id) => test(q(m).face(id)))
async function box(m, x, y, w, d, h) {
  const r = must(await K.draw.rectangle(m, { corners: [[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]] }), 'rectangle')
  must(await push(m, r.created.faces[0], h), 'push'); return m
}
const shapes = {
  box: () => box(new K.Model(), 0, 0, 4, 3, 2),
  async gable() {
    const m = await box(new K.Model(), 0, 0, 6, 4, 2.5); must(await K.draw.line(m, { points: [[0, 2, 2.5], [6, 2, 2.5]], closed: false }), 'ridge')
    const ridge = q(m).edgeIds().find((id) => { const p = q(m).edgePointAt(id, 0.5); return Math.hypot(p[0] - 3, p[1] - 2, p[2] - 2.5) < 1e-6 })
    must(await K.transformEntities(m, { entityIds: [ridge], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1.5, 1] } }, { bend: 'fold' }), 'lift'); return m
  },
  async cylinder() { const m = new K.Model(); const r = must(await K.draw.circle(m, { center: [1, 1, 0], radius: 0.5, normal: [0, 0, 1] }), 'circle'); must(await push(m, r.created.faces[0], 3), 'push'); return m },
  async cylinderAtOrigin() { const m = new K.Model(); const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 0.5, normal: [0, 0, 1] }), 'circle'); must(await push(m, r.created.faces[0], 3), 'push'); return m },
  async roundHole() {
    const m = await box(new K.Model(), 0, 0, 4, 4, 1); const top = faceAt(m, (f) => f.normal?.[2] > 0.9)
    must(await K.draw.circle(m, { center: [2, 2, 1], radius: 0.5, normal: [0, 0, 1], hostFaceId: top }), 'circle'); must(await push(m, faceAt(m, (f) => f.normal?.[2] > 0.9 && f.area < 1), -1), 'hole'); return m
  },
  async arch() {
    const m = await box(new K.Model(), 0, 0, 5, 0.3, 3); must(await K.draw.line(m, { points: [[1.5, 0, 1.5], [1.5, 0, 0], [3, 0, 0], [3, 0, 1.5]], closed: false }), 'legs')
    must(await K.draw.arcTwoPoint(m, { start: [1.5, 0, 1.5], end: [3, 0, 1.5], bulge: [2.25, 0, 2.25] }), 'arc'); must(await push(m, faceAt(m, (f) => f.normal?.[1] < -0.9 && f.area < 5), -0.3), 'door'); return m
  },
}
const diag = (a, b, c) => [a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 0, 0, 0, 0, 1]
const maps = { 'x 2': diag(2, 1, 1), 'z 1.5': diag(1, 1, 1.5), 'x 0.5, y 1.25, z 3': diag(0.5, 1.25, 3), 'z 10': diag(1, 1, 10), 'diagonal 2': [1.5, 0.5, 0, 0, 0.5, 1.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }
const det = (e) => e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5])
const inverse = (e) => { const d = det(e), c = (a, b, f, g) => (e[a] * e[b] - e[f] * e[g]) / d
  return [c(5, 10, 6, 9), c(2, 9, 1, 10), c(1, 6, 2, 5), 0, c(6, 8, 4, 10), c(0, 10, 2, 8), c(2, 4, 0, 6), 0, c(4, 9, 5, 8), c(1, 8, 0, 9), c(0, 5, 1, 4), 0, 0, 0, 0, 1] }
const stretch = async (m, elements) => must(await K.transformEntities(m, { entityIds: [...q(m).faceIds(), ...q(m).edgeIds().filter((id) => q(m).edge(id)?.wire)], matrix: { elements } }, { bend: 'fold', imprint: false }), 'stretch')
const ids = (m) => JSON.stringify([q(m).faceIds().sort(), q(m).edgeIds().sort(), q(m).vertexIds().sort()])
const curves = (m) => JSON.stringify(q(m).edgeIds().map((id) => { const c = q(m).edgeCurve(id); return c.kind + (c.radius === undefined ? '' : ` r${c.radius.toFixed(9)}`) }).sort())
const saved = (m) => JSON.stringify({ ...K.saveModel(m), version: '' })        // the stamp `version` is new at each save
const sci = (x) => Math.abs(x).toExponential(1), what = process.argv[2] ?? 'there'

if (what === 'there') for (const [shape, make] of Object.entries(shapes)) for (const [name, e] of Object.entries(maps)) {
  const m = await make(), before = [ids(m), curves(m)], v = vol(m), at = q(m).vertexIds().map((id) => [id, q(m).position(id)])
  await stretch(m, e); const ratio = vol(m) / v / Math.abs(det(e)) - 1, kept = ids(m) === before[0]; await stretch(m, inverse(e))
  console.log(shape, '|', name, '| volume off by', sci(ratio), '| ids kept', kept && ids(m) === before[0], '| back: curves the same', curves(m) === before[1], 'corners off by', sci(Math.max(...at.map(([id, p]) => Math.hypot(...p.map((x, i) => x - q(m).position(id)[i]))))), 'volume off by', sci(vol(m) / v - 1), 'problems', K.validate(m).problems.length)
}
if (what === 'edits') for (const shape of ['box', 'gable', 'roundHole', 'arch']) for (const name of ['x 2', 'x 0.5, y 1.25, z 3', 'diagonal 2']) {
  const edits = {
    'push a slope': async (m) => { const f = faceAt(m, (f) => Math.abs(f.normal?.[2] ?? 0) > 0.1 && Math.abs(f.normal[2]) < 0.95); return f ? push(m, f, 0.3) : null },
    'round recess': async (m) => { // on an upright side with four corners
      const f = faceAt(m, (f) => Math.abs(f.normal?.[2] ?? 1) < 0.01 && f.outline.length === 4 && !f.holes.length)
      const P = q(m).face(f).outline.map((id) => q(m).position(id)), center = [0, 1, 2].map((i) => P.reduce((s, p) => s + p[i], 0) / 4)
      const r = await K.draw.circle(m, { center, radius: 0.1, normal: q(m).face(f).normal, hostFaceId: f }); if (!r.ok) return r
      return push(m, faceAt(m, (f) => f.normal && Math.abs(f.area - Math.PI * 0.01) < 1e-4), -0.1)
    },
    inset: async (m) => K.offset(m, { mode: 'inset', faceIds: [faceAt(m, (f) => f.normal?.[2] > 0.95) ?? q(m).faceIds()[0]], distance: 0.1 }),
  }
  for (const [edit, run] of Object.entries(edits)) {
    const m = await shapes[shape](); await stretch(m, maps[name]); const r = await run(m); if (!r) continue
    const v = vol(m), n = JSON.stringify(q(m).counts()), round = curves(m).includes('arc r0.1'); await stretch(m, inverse(maps[name]))
    console.log(shape, '|', name, '|', edit, r.ok ? 'done' : r.error.code, round ? '| round there' : '', '| back: counts the same', n === JSON.stringify(q(m).counts()), 'volume off by', sci(vol(m) * Math.abs(det(maps[name])) / v - 1), 'problems', K.validate(m).problems.length)
  }
}
if (what === 'turns') { // two copies with different stretches, edited in turn
  const m = await shapes.box(), B = [1.3, 0.2, 0, 0, 0.2, 0.9, 0, 0, 0, 0, 1.7, 0, 0, 0, 0, 1]; let worst = 0
  for (let i = 0; i < 100; i++) { const e = i % 2 ? B : maps['x 2']; await stretch(m, e); const f = faceAt(m, (f) => f.normal?.[2] > 0.99), d = i % 4 < 2 ? 0.1 : -0.1, a = q(m).face(f).area, v = vol(m)
    must(await push(m, f, d), 'push'); worst = Math.max(worst, Math.abs(vol(m) - v - a * d)); await stretch(m, inverse(e)) }
  const P = q(m).vertexIds().map((id) => q(m).position(id)); console.log('100 edits: volume of each push off by at most', sci(worst), '| corners off in x and y by', sci(Math.max(...P.map((p) => Math.max(Math.min(Math.abs(p[0]), Math.abs(p[0] - 4)), Math.min(Math.abs(p[1]), Math.abs(p[1] - 3)))))), '| problems', K.validate(m).problems.length)
}
if (what === 'untouched') for (const [name, e] of Object.entries({ ...maps, 'x 1.3': diag(1.3, 1, 1), 'x 1.3, skewed': [1.3, 0.2, 0, 0, 0.2, 0.9, 0, 0, 0, 0, 1.7, 0, 0, 0, 0, 1] })) {
  const m = new K.Model(); for (let i = 0; i < 20; i++) await box(m, i * 4.137, i * 0.713, 3.21 + i / 7, 2.1, 2.44) // out to 84 m
  const at = q(m).vertexIds().map((id) => [id, q(m).position(id)]), first = K.saveModel(m); await stretch(m, e); await stretch(m, inverse(e))
  const off = at.map(([id, p]) => Math.hypot(...p.map((x, i) => x - q(m).position(id)[i]))); console.log(name, '| corners', off.length, 'changed', off.filter(Boolean).length, 'by at most', sci(Math.max(...off)), 'm | faces the kernel’s diff names', K.diff(first, K.saveModel(m)).faces.length, 'of', q(m).counts().faceCount)
}
if (what === 'undo') {
  const m = await shapes.box(), start = saved(m), first = K.saveModel(m), plain = m.clone(), side = m.clone(), e = maps['x 2'], top = (f) => f.normal?.[2] > 0.99
  await stretch(m, e); await stretch(m, inverse(e)); const d = K.diff(first, K.saveModel(m)); console.log('there and back: the kernel’s diff names', d.faces.length, 'faces and', d.halfEdges.length, 'half-edges'); K.undo(m); K.undo(m); console.log('both undone: byte-equal', saved(m) === start)
  await stretch(m, e); must(await push(m, faceAt(m, top), 0.1), 'push'); await stretch(m, inverse(e)); must(await push(plain, faceAt(plain, top), 0.1), 'push'); must(await push(side, faceAt(side, (f) => f.normal?.[0] > 0.99), 0.2), 'push')
  console.log('a push there and a plain push: the same diff', JSON.stringify(K.diff(first, K.saveModel(m))) === JSON.stringify(K.diff(first, K.saveModel(plain))))
  for (const [n, x] of [['plain', plain], ['there', m]]) { const r = await K.reconcile(first, K.saveModel(x), K.saveModel(side)); console.log('merged with another push,', n, r.ok ? 'done' : `${r.conflicts.length} conflicts`) }
  K.undo(m); K.undo(m); K.undo(m); console.log('stretch, push and stretch undone: byte-equal', saved(m) === start)
}
if (what === 'time') for (const n of (process.argv[3] ?? '1,16,40,100,400').split(',').map(Number)) {
  const m = new K.Model(); for (let i = 0; i < n; i++) await box(m, (i % 20) * 5, Math.floor(i / 20) * 5, 4, 3, 2)
  const t = []; for (let k = 0; k < 3; k++) { const a = performance.now(); await stretch(m, maps['x 2']); const b = performance.now(); await stretch(m, inverse(maps['x 2'])); t.push(`${(b - a).toFixed(0)} + ${(performance.now() - b).toFixed(0)}`) }
  const a = performance.now(); m.clone(); console.log(q(m).counts().faceCount, 'faces, there + back, ms:', t.join(', '), '| clone', (performance.now() - a).toFixed(1))
}
