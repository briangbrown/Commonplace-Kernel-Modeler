import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { performance } from 'node:perf_hooks'
import { marked } from '../pkg/node_modules/marked/lib/marked.esm.js'
const root = import.meta.dirname + '/../../../../../..'
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : p.endsWith('.md') && files.push(p) } })(root)
let raw = 0, html = 0, gz = 0; const kinds = {}; const t0 = performance.now(); let rawHtml = 0
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8'); const tokens = marked.lexer(text)
  marked.walkTokens(tokens, (t) => { kinds[t.type] = (kinds[t.type] || 0) + 1; if (t.type === 'html') rawHtml++ })
  const out = marked.parser(tokens); raw += Buffer.byteLength(text); html += Buffer.byteLength(out); gz += zlib.gzipSync(out).length
}
console.log({ files: files.length, raw, html, gz, perPageGz: Math.round(gz / files.length), ms: Math.round(performance.now() - t0), rawHtml, kinds })
for (const f of [root + '/designs/D013-units-typed-input.md']) { const o = marked.parse(fs.readFileSync(f, 'utf8')); console.log(path.basename(f), Buffer.byteLength(o), zlib.gzipSync(o).length) }
const seeded = 'Text <b>bold</b> and <img src=x>\n\n<div>block</div>\n'; const seen = []; marked.walkTokens(marked.lexer(seeded), (t) => { if (t.type === 'html') seen.push(t.raw) }); console.log('raw html tokens seen:', seen)
