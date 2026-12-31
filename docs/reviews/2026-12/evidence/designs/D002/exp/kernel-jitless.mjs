// Does switching the shared schema library to "no code generation" change how fast kernel verbs run in Node?
// One process per mode. 200 boxes: draw.rectangle then offset (push), then 400 more pushes.
const z = await import(process.env.PLUMBLINE + '/node_modules/zod/index.js')
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/dist/index.js').catch(async () => await import('@commonplace-technologies/kernel'))
const jitless = process.argv[2] !== 'jit'
if (jitless) z.config({ jitless: true })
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
console.log(`${jitless ? 'code generation off' : 'code generation on '}: 800 verb calls in ${runs[2].toFixed(0)} ms median of 5 (min ${runs[0].toFixed(0)}, max ${runs[4].toFixed(0)})`)
