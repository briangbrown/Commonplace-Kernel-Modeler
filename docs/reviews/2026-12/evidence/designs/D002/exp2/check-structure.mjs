// Structure check: reads the layer list (data) and every source file's import specifiers, type-only ones included.
// Usage: node check-structure.mjs [root]   exit 1 on any problem.
import fs from 'node:fs'
import path from 'node:path'
const root = path.resolve(process.argv[2] || '.')
const { layers, baseline } = JSON.parse(fs.readFileSync(path.join(root, 'layers.json'), 'utf8'))
const problems = []
// the list itself: every import names an earlier layer, so there can be no cycle
layers.forEach((l, i) => { for (const t of l.imports) if (layers.findIndex((x) => x.id === t) < 0 || layers.findIndex((x) => x.id === t) >= i) problems.push(`layer list: ${l.id} imports ${t}, which is not an earlier layer`) })
const files = []
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(ts|js|mjs)$/.test(f) && !f.endsWith('.d.ts')) files.push(p) } }
walk(path.join(root, 'src'))
const layerOf = (file) => layers.filter((l) => (file + '/').startsWith(path.join(root, l.path) + '/')).sort((a, b) => b.path.length - a.path.length)[0]
const SPEC = /\b(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
const found = new Set()
for (const file of files) {
  const rel = path.relative(root, file)
  const from = layerOf(file)
  if (!from) { problems.push(`${rel}: belongs to no layer`); continue }
  const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1')
  if (/\bimport\s*\(\s*[^'"\s)]/.test(text)) problems.push(`${rel}: an on-demand import must name its module as a literal`)
  // layers that run anywhere take time and randomness from the host
  if (from.runsIn === 'anywhere') { const amb = text.match(/\b(Date\.now|new Date\b|Math\.random|performance\.now|crypto\.(?:randomUUID|getRandomValues)|setTimeout|setInterval)/); if (amb) problems.push(`${rel}: ${from.id} reads ${amb[1]}; take it from the host`) }
  for (const m of text.matchAll(SPEC)) {
    const spec = m[1] || m[2]
    let v = null
    if (spec.startsWith('.')) {
      const target = path.resolve(path.dirname(file), spec)
      const to = layerOf(target)
      if (!to) v = `imports ${path.relative(root, target)}, which belongs to no layer`
      else if (to.id !== from.id) {
        if (!from.imports.includes(to.id)) v = `${from.id} may not import ${to.id}`
        else if (path.relative(path.join(root, to.path), target) !== 'index.ts') v = `${from.id} reaches past the index of ${to.id}`
      }
    } else if (spec.startsWith('node:')) { if (from.runsIn !== 'node') v = `${from.id} may not import ${spec}` }
    else {
      const pkg = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')
      if (!from.packages.includes(pkg)) v = `${from.id} may not import the package ${pkg}`
    }
    if (!v) continue
    const key = `${rel}: ${v}`
    found.add(key)
    if (!baseline.includes(key)) problems.push(key)
  }
}
for (const b of baseline) if (!found.has(b)) problems.push(`baseline entry no longer occurs, delete it: ${b}`)
console.log(problems.length ? problems.join('\n') : `ok: ${files.length} files, ${layers.length} layers, ${baseline.length} baseline entries`)
process.exitCode = problems.length ? 1 : 0
