// Bundle the miniature tree the way the design proposes: two entries (page, core), ESM chunks, hashed names, source maps, a metafile.
const { build } = await import(process.env.PLUMBLINE + '/node_modules/esbuild/lib/main.js')
import fs from 'node:fs'
fs.rmSync('dist', { recursive: true, force: true })
const t0 = performance.now()
const r = await build({
  entryPoints: { app: 'src/hosts/browser/main.ts', core: 'src/core/api/index.ts' },
  bundle: true, format: 'esm', splitting: true, minify: true, sourcemap: true, target: 'es2022',
  outdir: 'dist', entryNames: '[name]-[hash]', chunkNames: 'chunks/[name]-[hash]', metafile: true, legalComments: 'none', logLevel: 'silent',
})
const ms = Math.round(performance.now() - t0)
fs.writeFileSync('dist/meta.json', JSON.stringify(r.metafile))
const outs = Object.entries(r.metafile.outputs).filter(([f]) => f.endsWith('.js'))
for (const [f, o] of outs) {
  const from = {}
  for (const [i, v] of Object.entries(o.inputs)) { const k = i.includes('node_modules/') ? i.split('node_modules/')[1].split('/').slice(0, i.includes('node_modules/@') ? 2 : 1).join('/') : i.split('/').slice(0, 3).join('/'); from[k] = (from[k] || 0) + v.bytesInOutput }
  console.log(f.padEnd(34), String(o.bytes).padStart(9), 'bytes', o.entryPoint ? `entry ${o.entryPoint}` : 'chunk', JSON.stringify(from))
}
console.log('maps:', Object.keys(r.metafile.outputs).filter((f) => f.endsWith('.map')).length, ' build ms:', ms)
// Boundary check on the graph: who imports the kernel and three?
const bad = []
for (const [file, input] of Object.entries(r.metafile.inputs)) {
  if (file.includes('node_modules/')) continue
  for (const imp of input.imports) {
    if (imp.path.includes('node_modules/@commonplace-technologies/') && !file.startsWith('src/core/kernel/')) bad.push(`${file} imports the kernel`)
    if (imp.path.includes('node_modules/three/') && !file.startsWith('src/client/view/')) bad.push(`${file} imports three`)
    if (imp.path.startsWith('src/core/') && !file.startsWith('src/core/') && imp.path !== 'src/core/api/index.ts') bad.push(`${file} reaches into the core: ${imp.path}`)
  }
}
console.log('boundary problems:', bad.length ? bad : 'none')
// Does the core entry reach client code or three?
const reach = (entry) => { const seen = new Set(); const go = (f) => { if (seen.has(f)) return; seen.add(f); for (const i of r.metafile.inputs[f]?.imports || []) go(i.path) }; go(entry); return [...seen] }
const coreFiles = reach('src/core/api/index.ts')
console.log('core entry reaches client or three:', coreFiles.some((f) => f.startsWith('src/client/') || f.includes('node_modules/three/')))
