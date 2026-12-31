// Two-stage build: libraries pre-bundled one file each (no splitting), then application code with splitting and the libraries external.
const { build } = await import(process.env.PLUMBLINE + '/node_modules/esbuild/lib/main.js')
import fs from 'node:fs'
import path from 'node:path'
fs.rmSync('dist2', { recursive: true, force: true })
fs.mkdirSync('lib-entries', { recursive: true })
fs.writeFileSync('lib-entries/kernel.js', "export * from '@commonplace-technologies/kernel'\n")
fs.writeFileSync('lib-entries/zod.js', "export * from 'zod'\n")
const common = { bundle: true, format: 'esm', minify: true, sourcemap: true, target: 'es2022', metafile: true, legalComments: 'none', logLevel: 'silent' }
const t0 = performance.now()
// stage 1a: zod on its own; 1b: the kernel, with zod external
const s1a = await build({ ...common, entryPoints: { zod: 'lib-entries/zod.js' }, outdir: 'dist2/lib', entryNames: '[name]-[hash]' })
const zodFile = Object.keys(s1a.metafile.outputs).find((f) => f.endsWith('.js'))
const libPlugin = (map) => ({ name: 'libs', setup(b) { b.onResolve({ filter: /^[^./]/ }, (a) => (map[a.path] ? { path: map[a.path], external: true } : null)) } })
const s1b = await build({ ...common, entryPoints: { kernel: 'lib-entries/kernel.js' }, outdir: 'dist2/lib', entryNames: '[name]-[hash]', plugins: [libPlugin({ zod: './' + path.basename(zodFile) })] })
const kernelFile = Object.keys(s1b.metafile.outputs).find((f) => f.endsWith('.js'))
// stage 2: application code
const s2 = await build({ ...common, splitting: true, entryPoints: { app: 'src/hosts/browser/main.ts', core: 'src/core/api/index.ts' }, outdir: 'dist2', entryNames: '[name]-[hash]', chunkNames: 'chunks/[name]-[hash]',
  plugins: [libPlugin({ '@commonplace-technologies/kernel': './lib/' + path.basename(kernelFile), zod: './lib/' + path.basename(zodFile) })] })
const ms = Math.round(performance.now() - t0)
const size = (f) => fs.statSync(f).size
const files = []
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p) } }
walk('dist2')
for (const f of files.filter((f) => f.endsWith('.js')).sort()) console.log(f.padEnd(40), String(size(f)).padStart(9))
console.log('js files:', files.filter((f) => f.endsWith('.js')).length, ' maps:', files.filter((f) => f.endsWith('.map')).length, ' build ms:', ms)
const app = Object.entries(s2.metafile.outputs).find(([, o]) => o.entryPoint === 'src/hosts/browser/main.ts')
console.log('app entry imports:', app[1].imports.map((i) => `${i.kind}:${i.path}${i.external ? ' (external)' : ''}`))
const core = Object.entries(s2.metafile.outputs).find(([, o]) => o.entryPoint === 'src/core/api/index.ts')
console.log('core entry imports:', core[1].imports.map((i) => `${i.kind}:${i.path}${i.external ? ' (external)' : ''}`))
