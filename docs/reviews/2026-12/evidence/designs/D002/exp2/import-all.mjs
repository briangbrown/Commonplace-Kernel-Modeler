// Import every source module in Node, with no page: a module that touches the page while it loads fails here.
import fs from 'node:fs'
import path from 'node:path'
const root = path.resolve(process.argv[2] || '.', 'src')
const files = []
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(f) && !f.endsWith('.d.ts')) files.push(p) } }
walk(root)
let bad = 0
for (const f of files) {
  if (/hosts\/browser\/main\.ts$/.test(f)) continue // the page entry is the one module allowed to start things
  try { await import(f) } catch (e) { bad++; console.log(`${path.relative(root, f)}: ${e.constructor.name}: ${e.message}`) }
}
console.log(`${files.length - 1} modules imported, ${bad} failed; typeof document: ${typeof document}`)
process.exitCode = bad ? 1 : 0
