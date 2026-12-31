// Run the miniature core in plain Node, with no build step and no page.
import { createCore } from './src/core/api/index.ts'

let n = 0
const core = await createCore({ clock: () => 0, ids: { next: () => `id${n++}` }, writer: 'tester' })
const seen: string[][] = []
core.subscribe((record) => { seen.push(record.changed) })
core.subscribe(() => { throw new Error('a failing subscriber') })
const r = await core.run({ type: 'rectangle', corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] })
const q = await core.query('faceCount')
console.log(JSON.stringify({ result: r, faceCount: q, records: seen }))
console.log('document' in globalThis ? 'a page is present' : 'no page: typeof document is ' + typeof (globalThis as { document?: unknown }).document)
