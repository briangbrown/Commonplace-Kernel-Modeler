// Bundle today's app.js as the application chunk would be built: minified, with a source map, vendor.js left external.
const { build } = await import(process.env.PLUMBLINE + '/node_modules/esbuild/lib/main.js')
import fs from 'node:fs'
import zlib from 'node:zlib'
const out = new URL('./out/', import.meta.url).pathname
const times = []
for (let k = 0; k < 7; k++) {
  fs.rmSync(out, { recursive: true, force: true })
  const t = performance.now()
  await build({ entryPoints: [process.env.PLUMBLINE + '/app.js'], bundle: true, format: 'esm', minify: true, sourcemap: true, target: 'es2022', external: ['./vendor.js'], outfile: out + 'app.js', legalComments: 'none', logLevel: 'silent' })
  times.push(performance.now() - t)
}
times.sort((a, b) => a - b)
const src = fs.readFileSync(process.env.PLUMBLINE + '/app.js')
const js = fs.readFileSync(out + 'app.js')
const map = fs.readFileSync(out + 'app.js.map')
console.log(`source ${src.length} bytes (${zlib.gzipSync(src, { level: 9 }).length} gzip); minified ${js.length} bytes (${zlib.gzipSync(js, { level: 9 }).length} gzip); map ${map.length} bytes; build ${times[3].toFixed(0)} ms median of 7 (min ${times[0].toFixed(0)}, max ${times[6].toFixed(0)})`)
