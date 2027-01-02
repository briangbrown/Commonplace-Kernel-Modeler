// The document record of D010 as tables of records with fields, the rules it must keep, and edits as lists of writes.
// A write: {op:'add',table,id,value} | {op:'set',table,id,field,value} (value undefined: remove the field) | {op:'del',table,id}
// Tables: def, inst, obj, doc (one record "doc"; a setting is a field "set:<key>"). Tags on a thing: field "tag:<id>" = true.
export const TABLES = ['doc', 'def', 'inst', 'obj']
export const clone = (x) => structuredClone(x)
export const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** document.json of the two measurement models -> tables. Attributes become flat fields: no child is made later by two people. */
export function fromDocument(d) {
  const t = { doc: { doc: { name: d.name, root: d.root } }, def: {}, inst: {}, obj: {} }
  for (const [k, v] of Object.entries(d.settings)) t.doc.doc['set:' + k] = v
  const flat = (r) => { const { attributes = {}, data, id, ...rest } = r, o = { ...rest }
    for (const [k, v] of Object.entries(attributes)) k === 'tag' ? (o['tag:' + v] = true) : (o['attr:' + k] = v)
    if (data) for (const [k, v] of Object.entries(data)) o['data:' + k] = v
    return o }
  for (const x of Object.values(d.definitions)) t.def[x.id] = flat(x)
  for (const x of Object.values(d.instances)) t.inst[x.id] = flat(x)
  for (const x of Object.values(d.objects)) t.obj[x.id] = flat(x)
  return t
}
export function write(t, w) {            // on plain tables; a write to a record that is gone does nothing
  if (w.op === 'add') t[w.table][w.id] = clone(w.value)
  else if (w.op === 'del') delete t[w.table][w.id]
  else { const r = t[w.table][w.id]; if (!r) return false; if (w.value === undefined) delete r[w.field]; else r[w.field] = clone(w.value) }
  return true
}
/** D010's invariants that the record alone can show. faces(version) names the faces of a definition version. */
export function check(t, faces) {
  const bad = [], root = t.doc.doc.root
  for (const [id, i] of Object.entries(t.inst)) {
    if (!i.parent || !i.definition || !i.matrix) { bad.push(['half a record', id]); continue }
    if (!t.def[i.parent]) bad.push(['missing parent', id])
    if (!t.def[i.definition]) bad.push(['missing definition', id])
    if (i.definition === root) bad.push(['places the root', id])
  }
  const kids = {}, used = new Set()
  for (const i of Object.values(t.inst)) { (kids[i.parent] ??= new Set()).add(i.definition); used.add(i.definition) }
  const state = {}, height = {}, loop = new Set()
  const walk = (d) => { if (state[d] === 2) return height[d]; if (state[d] === 1) { loop.add(d); return 0 }
    state[d] = 1; let h = 0; for (const k of kids[d] ?? []) h = Math.max(h, 1 + walk(k)); state[d] = 2; return height[d] = h }
  for (const d in t.def) walk(d)
  for (const d of loop) bad.push(['cycle', d])
  if (Math.max(0, ...Object.values(height)) > 32) bad.push(['deeper than 32', root])
  const names = new Map()
  for (const [id, d] of Object.entries(t.def)) {
    if (!d.kind || !d.version) { bad.push(['half a record', id]); continue }
    if (d.kind === 'group' && !used.has(id)) bad.push(['unused group', id])
    if (d.kind === 'component') { if (names.has(d.name)) bad.push(['name used twice', id]); names.set(d.name, id) }
    if (faces) for (const k in d) if (k.startsWith('paint:') && !faces(d.version).includes(k.slice(6))) bad.push(['paint on a missing face', id])
  }
  for (const [id, o] of Object.entries(t.obj)) {
    if (!o.type) { bad.push(['half a record', id]); continue }
    const r = o.ref; if (r && (!t.def[r.definition] || t.def[r.definition].version !== r.version)) bad.push(['reference not current', id])
  }
  return bad
}
/** Ids in data that name nothing: D010 reads them as absent, so they break no rule. */
export const dangling = (t) => ['inst', 'obj'].flatMap((k) => Object.entries(t[k]).flatMap(([id, r]) =>
  Object.keys(r).filter((f) => f.startsWith('tag:') && !t.obj[f.slice(4)]).map((f) => id + ' ' + f)))
/** Which of a person's writes are not in the result. This is work that somebody lost. */
export const lost = (t, writes) => writes.filter((w) => w.op === 'del' ? t[w.table][w.id] : w.op === 'add' ? !t[w.table][w.id]
  : !t[w.table][w.id] || !same(t[w.table][w.id][w.field], w.value))
/** A pure function of the record that makes it valid, so that every copy repairs alike. It hides records: work can vanish. */
export function repair(t, faces) {
  t = clone(t); const gone = []
  const drop = (table, id) => { gone.push(table + ' ' + id); delete t[table][id] }
  for (let n = 0; n < 200; n++) { const bad = check(t, faces); if (!bad.length) break
    const [why, id] = bad[0]
    if (why === 'cycle') drop('inst', Object.keys(t.inst).filter((i) => t.inst[i].definition === id && reaches(t, id, t.inst[i].parent)).sort()[0])
    else if (why === 'name used twice') t.def[id].name += ' 2'
    else if (why === 'reference not current') { delete t.obj[id].ref }
    else if (why === 'paint on a missing face') for (const k in t.def[id]) { if (k.startsWith('paint:') && !faces(t.def[id].version).includes(k.slice(6))) delete t.def[id][k] }
    else if (why === 'unused group') { for (const i in t.inst) if (t.inst[i].parent === id) drop('inst', i); drop('def', id) }
    else drop(t.inst[id] ? 'inst' : t.def[id] ? 'def' : 'obj', id)
  }
  return { t, gone }
}
function reaches(t, from, to) { const seen = new Set(), go = (d) => d === to || (!seen.has(d) && (seen.add(d), Object.values(t.inst).some((i) => i.parent === d && go(i.definition)))); return go(from) }
