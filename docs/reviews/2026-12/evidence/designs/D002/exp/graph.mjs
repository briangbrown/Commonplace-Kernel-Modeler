import fs from 'node:fs'
const meta = JSON.parse(fs.readFileSync(process.argv[2] || 'dist/meta.json', 'utf8'))
const outs = meta.outputs
const js = Object.keys(outs).filter((f) => f.endsWith('.js'))
const closure = (entry, kinds) => { const seen = new Set(); const go = (f) => { if (seen.has(f)) return; seen.add(f); for (const i of outs[f].imports) if (kinds.includes(i.kind) && outs[i.path]) go(i.path) }; go(entry); return [...seen] }
const sum = (fs_) => fs_.reduce((a, f) => a + outs[f].bytes, 0)
console.log('js files:', js.length, ' total bytes:', sum(js))
for (const e of js.filter((f) => outs[f].entryPoint)) {
  const upfront = closure(e, ['import-statement'])
  const all = closure(e, ['import-statement', 'dynamic-import'])
  console.log(`${e} (${outs[e].entryPoint}): up front ${upfront.length} files, ${sum(upfront)} bytes; on demand ${all.length - upfront.length} files, ${sum(all) - sum(upfront)} bytes`)
}
const big = js.map((f) => [f, outs[f].bytes]).sort((a, b) => b[1] - a[1]).slice(0, 6)
console.log('largest:', big.map(([f, b]) => `${f.replace('dist/', '')} ${b}`).join(' | '))
