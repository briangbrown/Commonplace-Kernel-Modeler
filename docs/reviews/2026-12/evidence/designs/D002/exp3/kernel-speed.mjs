// Does switching the schema library's code generation off change how fast kernel verbs run in Node?
// The switch is set BEFORE the kernel module is evaluated, because the library decides when a schema is built.
// One process per mode. Each run: 200 boxes (draw.rectangle, then a push), then 400 more pushes: 800 verb calls.
const off = process.argv[2] !== 'on'
const Real = Function
let made = 0
globalThis.Function = new Proxy(Real, {
  construct(t, a, nt) { made++; return Reflect.construct(t, a, nt) },
  apply(t, th, a) { made++; return Reflect.apply(t, th, a) },
})
const R = process.env.PLUMBLINE + '/node_modules/'
const z = await import(R + 'zod/index.js')
if (off) z.config({ jitless: true })
const K = await import(R + '@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'bench' })
const runs = []
for (let k = 0; k < 5; k++) {
  const m = new K.Model()
  const t = performance.now()
  let refused = 0
  const tops = []
  for (let i = 0; i < 200; i++) {
    const x = (i % 20) * 3, y = Math.floor(i / 20) * 3
    const r = await K.draw.rectangle(m, { corners: [[x, y, 0], [x + 2, y, 0], [x + 2, y + 2, 0], [x, y + 2, 0]] })
    if (!r.ok) { refused++; continue }
    const p = await K.offset(m, { mode: 'push', faceIds: [...r.created.faces], distance: 2 })
    if (!p.ok) refused++
    else tops.push(r.created.faces[0])
  }
  for (let i = 0; i < 400; i++) { const p = await K.offset(m, { mode: 'push', faceIds: [tops[i % tops.length]], distance: 0.01 }); if (!p.ok) refused++ }
  runs.push(performance.now() - t)
  if (k === 0) console.log(`  faces ${K.query(m).counts().faceCount}, refused ${refused}`)
}
runs.sort((a, b) => a - b)
console.log(`code generation ${off ? 'off' : 'on '}: 800 verb calls in ${runs[2].toFixed(0)} ms median of 5 (min ${runs[0].toFixed(0)}, max ${runs[4].toFixed(0)}); functions made from text: ${made}`)
