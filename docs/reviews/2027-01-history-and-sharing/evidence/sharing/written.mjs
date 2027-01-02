// Run: node written.mjs    D032's table exactly as written, without the three additions of the CRDT study, on its 25 pairs; then with one more row:
// "one side pointed a copy at another definition, the other changed the definition it placed: a question". No list of what was read is needed for that.
import { base, PAIRS, faces } from './pairs-list.mjs'; import { check, clone, write, lost, same } from './record.mjs'; import { commits } from './simple.mjs'
const at = (b, ws) => { const t = clone(b); ws.forEach((w) => write(t, w)); return t }
const row = (b, one, two) => { const o = at(b, one), t = at(b, two), q = []; for (const id in b.inst) { const d = b.inst[id].definition; if (o.inst[id] && o.inst[id].definition !== d && t.def[d] && !same(b.def[d], t.def[d])) q.push(`${id} was pointed elsewhere, ${d} was changed`) } return q }
let asked = { written: 0, row: 0 }, out = []
for (const [name, want, a, b] of PAIRS) { const r = {}
  for (const [x, y] of [[a, b], [b, a]]) { const c = commits(base(), x, y, { faces }), q = [...row(base(), a, b), ...row(base(), b, a)], l = lost(c.t, a).length + lost(c.t, b).length, bad = check(c.t, faces)
    const silent = !c.questions.length && (bad.length || l || /ask/.test(want) && !/both or ask/.test(want)); (r.a ??= []).push(c.questions.length ? 'asks' : silent ? 'SILENT' : 'merges'); (r.b ??= []).push(c.questions.length || q.length ? 'asks' : silent ? 'SILENT' : 'merges'); (r.rules ??= []).push(c.onlyByRules) }
  out.push([name, want, r.a.join('/'), r.b.join('/'), r.rules.includes(true) ? 'caught only by the rules of D010' : '']) }
for (const o of out) console.log(o[0].padEnd(50), ('[' + o[1] + ']').padEnd(14), o[2].padEnd(16), o[3].padEnd(16), o[4])
