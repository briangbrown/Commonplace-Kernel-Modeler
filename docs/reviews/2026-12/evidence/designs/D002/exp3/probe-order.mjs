// When does the kernel build its schemas, and when must the schema library's code generation be switched off?
// Counts every construction of a function from text (the library's probe and its generated checkers).
// Modes: none | after (switch set after the kernel module is evaluated) | before (set before it).
const mode = process.argv[2] || 'none'
const Real = Function
let made = 0
globalThis.Function = new Proxy(Real, {
  construct(t, a, nt) { made++; return Reflect.construct(t, a, nt) },
  apply(t, th, a) { made++; return Reflect.apply(t, th, a) },
})
const R = process.env.PLUMBLINE + '/node_modules/'
const z = await import(R + 'zod/index.js')
const log = (label) => console.log(`  ${mode.padEnd(6)} ${label.padEnd(34)} functions made from text so far: ${made}`)
log('after the schema library loads')
if (mode === 'before') z.config({ jitless: true })
const K = await import(R + '@commonplace-technologies/kernel/index.js')
log('after the kernel module is evaluated')
if (mode === 'after') z.config({ jitless: true })
await K.loadKernel({ writer: 'probe' })
log('after loadKernel()')
const m = new K.Model()
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]] })
const p = await K.offset(m, { mode: 'push', faceIds: [...r.created.faces], distance: 2 })
log(`after two verbs (ok ${r.ok} ${p.ok})`)
const s = K.saveModel ? await K.saveModel(m) : null
log('after saveModel')
