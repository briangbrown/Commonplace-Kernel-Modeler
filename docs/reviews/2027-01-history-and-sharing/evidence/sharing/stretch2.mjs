// Run: node stretch2.mjs    ADR-0043: an edit in a stretched copy stretches the solid, edits it and takes the stretch back. What does that do
// to D032's merge with another person's edit, and to running my edit again?
import { createCore, open, ok, run, K, harmed, byPlace } from './house.mjs'
import { mergeDefinition } from '../../../2026-12/evidence/designs/D032/define.mjs'
const plain = (x) => JSON.parse(JSON.stringify(x))
for (const [name, turnBy] of [['upright box', null], ['turned box', [0.8, 0.6]]]) {
  const T = (p) => turnBy ? [p[0] * turnBy[0] - p[1] * turnBy[1], p[0] * turnBy[1] + p[1] * turnBy[0], p[2]] : p
  const c0 = await createCore(); const { faces } = await ok(c0.run('line', { points: [[0, 0, 0], [7.1, 0, 0], [7.1, 5.3, 0], [0, 5.3, 0]].map(T), closed: true })); const f0 = c0.faces().find((f) => f.id === faces[0]); await ok(c0.run('push', { face: f0.id, distance: f0.normal[2] > 0 ? 3.3 : -3.3 }))
  for (const x of [1, 3, 5]) { const r = await ok(c0.run('rectangle', { corners: [[x, 0, 1], [x + .7, 0, 1], [x + .7, 0, 2.1], [x, 0, 2.1]].map(T) })); const f = c0.faces().find((z) => z.id === r.faces[0]), out = T([0, -1, 0]); await ok(c0.run('push', { face: f.id, distance: f.normal[0] * out[0] + f.normal[1] * out[1] > 0 ? -.2 : .2 })) }
  const text = c0.save(), base = plain(K.saveModel((await open(text)).raw.doc.root.model)), pick = (c, from, dir) => c.raw.doc.root.q.pickFace(from, dir).faceId
  const strip = ({ format, formatVersion, mesh }) => ({ format, formatVersion, mesh }), rec = (c) => strip(plain(K.saveModel(c.raw.doc.root.model)))
  for (const k of [2, 1.7, 1.3, 3, 0.7, 2.37]) {
    const m = [k, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], back = [1 / k, ...m.slice(1)], all = (c) => c.raw.doc.root.q.faceIds()
    const ana = await open(text); for (const step of ['there', 'push', 'back']) { if (step === 'push') await ok(ana.run('push', { face: pick(ana, [...T([3, 2]), 50], [0, 0, -1]), distance: .5 })); else { const r = await K.transformEntities(ana.raw.doc.root.model, { entityIds: all(ana), matrix: { elements: step === "there" ? m : back } }, { bend: 'fold' }); if (r.ok === false) throw new Error('refused ' + JSON.stringify(r).slice(0, 200)) } }
    const plainAna = await open(text); await ok(plainAna.run('push', { face: pick(plainAna, [...T([3, 2]), 50], [0, 0, -1]), distance: .5 }))
    const bob = await open(text); await ok(bob.run('push', { face: bob.raw.doc.root.q.pickFace(T([3.3, -5, 1.5]), T([0, 1, 0])).faceId, distance: -.1 }))
    const A = rec(ana), P = rec(plainAna), B = rec(bob), S = strip(base)
    const moved = (X) => { const by = new Map(S.mesh.vertices.map((v) => [v.id, JSON.stringify(v)])); return X.mesh.vertices.filter((v) => by.has(v.id) && by.get(v.id) !== JSON.stringify(v)).length }
    const say = async (X) => { const r = await K.reconcile(plain(S), plain(X), plain(B), { rerun: false }); const q = await mergeDefinition(plain(S), plain(X), plain(B), () => 'mine', 'checks'); return `reconcile ${r.ok ? 'ok' : 'asks (' + r.conflicts.length + ')'}, D032's rule ${!q.ok ? q.code : q.questions.length ? 'asks: ' + q.questions.map((z) => z.why).join(', ') : 'ok'}` }
    console.log(`${name}, stretch ${k} | points of ${S.mesh.vertices.length} that changed: plain push ${moved(P)}, in the stretched copy ${moved(A)} | with Bob making the middle window deeper: plain push ${await say(P)} | stretched push ${await say(A)}`)
  } }
