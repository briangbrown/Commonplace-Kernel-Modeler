const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'abcdefgh1234' })
const m = new K.Model(); const r = K.draw?.box?.(m, { min:[0,0,0], max:[1,2,3] }) ?? null
console.log(Object.keys(K.draw||{}), r && r.ok, r && r.code, r&&r.message)
const q = K.kernelQuery(m.mesh ?? m); console.log(q.counts?.(), q.bounds(), q.massProperties()?.volume)
