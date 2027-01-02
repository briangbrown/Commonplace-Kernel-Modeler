// The two simpler ways. relay(): field by field, the later in one order wins. commits(): D033's commit with D032's merge of records.
import { clone, write, same, check, TABLES } from './record.mjs'

/** first and second: lists of writes made on the same base. The relay puts first before second. Nobody is told anything. */
export function relay(base, first, second) { const t = clone(base); for (const w of [...first, ...second]) write(t, w); return t }

const apply = (base, ws) => { const t = clone(base); ws.forEach((w) => write(t, w)); return t }
/** D032's table for records, done by the second person's browser. policy 'ask': every difference is a question (D032 as written).
 *  policy 'live': for a simple field the later one wins and the other person gets a notice. On a question "theirs" stands (D033). */
export function commits(base, first, second, { policy = 'ask', faces } = {}) {
  const theirs = apply(base, first), mine = apply(base, second), out = clone(theirs), questions = [], notices = []
  const simple = (f) => policy === 'live' && !['version', 'definition', 'parent', 'ref', 'kind'].includes(f)
  for (const k of TABLES) for (const id of new Set([...Object.keys(base[k]), ...Object.keys(mine[k])])) {
    const b = base[k][id], m = mine[k][id], t = theirs[k][id]
    if (!b) { out[k][id] = clone(m); continue }                                    // I added it: ids are random, so no clash
    if (same(b, m)) { if (k === 'inst' && !t && !same(base.def[b.definition], mine.def[b.definition]) && mine.def[b.definition]) questions.push(`they removed ${k} ${id}, I changed the definition it places`); continue }
    if (!m) { if (!t) continue
      const used = k === 'inst' && !same(base.def[b.definition], theirs.def[b.definition])   // "or the definition it places"
      if (!same(b, t) || used) questions.push(`I removed ${k} ${id}, they changed it`); else delete out[k][id]
      continue }
    if (!t) { questions.push(`they removed ${k} ${id}, I changed it`); continue }
    for (const f of new Set([...Object.keys(b), ...Object.keys(m)])) {
      if (same(b[f], m[f]) || same(m[f], t[f])) continue
      if (same(b[f], t[f])) { if (m[f] === undefined) delete out[k][id][f]; else out[k][id][f] = clone(m[f]) }
      else if (simple(f) && !(f === 'matrix' && (!same(b.parent, t.parent) || !same(b.parent, m.parent)))) {
        out[k][id][f] = clone(m[f]); notices.push(`${k} ${id}.${f}`) }
      else questions.push(`both changed ${k} ${id}.${f}`) }
  }
  const byTable = questions.length                                                 // "Then D010's invariants apply"
  for (let n = 0; n < 9; n++) for (const [why, id] of check(out, faces)) {
    if (why === 'name used twice') out.def[id].name += ' 2'
    if (why === 'reference not current' && out.def[out.obj[id].ref.definition] && faces?.(out.def[out.obj[id].ref.definition].version).includes(out.obj[id].ref.id)) out.obj[id].ref.version = out.def[out.obj[id].ref.definition].version   // D010's resolver
    if (why === 'unused group' && !Object.values(out.inst).some((i) => i.parent === id)) delete out.def[id]   // both copies went: the group goes too
    else if (why === 'unused group' && out.def[id] && !Object.values(out.inst).some((i) => i.definition === id)) { for (const i in out.inst) if (out.inst[i].parent === id && same(out.inst[i], base.inst[i])) delete out.inst[i] }   // and what it held, if nobody changed it
  }
  const left = check(out, faces)
  for (const [why, id] of left) questions.push(`rule: ${why} ${id}`)
  // Atomic: if anything needs an answer, this whole transaction is held, and the shared record is what was accepted first.
  return { t: questions.length ? theirs : out, questions, notices, onlyByRules: !byTable && left.length > 0 }
}
