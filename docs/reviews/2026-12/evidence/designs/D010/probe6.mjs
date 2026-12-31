// D010: what kernel ids look like per kind, and whether ids of different kinds can collide within one model.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'abcdefghijkl' })
const m = new K.Model()
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] })
await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 })
const q = K.query(m)
const f = q.faceIds(), e = q.edgeIds(), v = q.vertexIds()
console.log('faces', f.slice(0, 3), 'edges', e.slice(0, 3), 'vertices', v.slice(0, 3))
const all = [...f, ...e, ...v]
console.log('total', all.length, 'distinct', new Set(all).size)
console.log('model id', m.id, 'bodies', q.bodyIds ? q.bodyIds().slice(0, 2) : 'n/a')
