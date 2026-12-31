// How long does the schema library take to check the instance table of the Building reference model (20,000 instances)?
// Run once with code generation off (what a page under script-src 'self' gets) and once with it on.
const z = await import(process.env.PLUMBLINE + '/node_modules/zod/index.js')
const jitless = process.argv[2] !== 'jit'
z.config({ jitless })
const Matrix = z.array(z.number()).length(16)
const Instance = z.strictObject({ id: z.string().min(1).max(64), definition: z.string().min(1).max(64), parent: z.string().min(1).max(64), name: z.string().max(200), matrix: Matrix })
const Table = z.array(Instance).max(50000)
const rows = Array.from({ length: 20000 }, (_, i) => ({ id: 'i' + i, definition: 'd' + (i % 500), parent: 'root', name: 'Instance ' + i, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i, i * 2, 0, 1] }))
const text = JSON.stringify(rows)
const times = []
for (let k = 0; k < 9; k++) { const data = JSON.parse(text); const t = performance.now(); const r = Table.safeParse(data); times.push(performance.now() - t); if (!r.success) throw new Error('refused') }
times.sort((a, b) => a - b)
const tj = []
for (let k = 0; k < 9; k++) { const t = performance.now(); JSON.parse(text); tj.push(performance.now() - t) }
tj.sort((a, b) => a - b)
console.log(`${jitless ? 'code generation off' : 'code generation on '}: check ${times[4].toFixed(1)} ms median of 9 (min ${times[0].toFixed(1)}), JSON.parse ${tj[4].toFixed(1)} ms, text ${(text.length / 1e6).toFixed(2)} MB, node ${process.version}`)
