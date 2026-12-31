// D010 measurement 2: how the length of the kernel writer name changes saved size.
// Run: node writer-size.mjs <writer or "-" for none>
import zlib from 'node:zlib'
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
const w = process.argv[2]
await K.loadKernel(w && w !== '-' ? { writer: w } : undefined)
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code}`); return r }
const m = new K.Model()
for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
  const x = i * 3, y = j * 3
  const r = must(await K.draw.rectangle(m, { corners: [[x, y, 0], [x + 2, y, 0], [x + 2, y + 2, 0], [x, y + 2, 0]] }), 'rect')
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 }), 'push')
}
const q = K.query(m)
const text = JSON.stringify(K.saveModel(m))
const bare = JSON.stringify(K.saveModel(m).mesh)
console.log(JSON.stringify({
  writer: w, writerLength: w === '-' ? 0 : w.length, sampleId: q.faceIds()[0], lastId: q.faceIds().at(-1),
  faces: q.counts().faceCount, jsonBytes: text.length, bareMeshBytes: bare.length,
  gzipBytes: zlib.gzipSync(text, { level: 9 }).length, brotliBytes: zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length,
}))
