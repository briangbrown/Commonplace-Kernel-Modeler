// A merge of two saved documents against their base, as D032's tables say: records field by field, geometry by definition.
// geometry: 'records' = the kernel's `reconcile` on records, 'rerun' = its default, which runs the other side's kernel edits again
// (needs `since`, given by the caller), 'rule' = D032's prototype with its four checks (define.mjs in the evidence of D032).
import { K } from './house.mjs';
import { mergeDefinition } from '../../../2026-12/evidence/designs/D032/define.mjs';
const J = JSON.stringify;
export class Question extends Error {}
export async function merge(baseText, mineText, theirText, geometry, { carry = null, full = null } = {}) {
  const [b, m, y] = [baseText, mineText, theirText].map((t) => JSON.parse(t)), out = structuredClone(m); let renamed = {};
  const three = (x, p, q, what) => { if (J(p) === J(q)) return p; if (J(x) === J(p)) return q; if (J(x) === J(q)) return p; throw new Question(what + ' changed by both'); };
  const colors = (x, p, q) => { const [A, B, C] = [x, p, q].map((l) => new Map(l)), keys = new Set([...A.keys(), ...B.keys(), ...C.keys()]), r = []; for (const k of keys) { const v = three(A.get(k) ?? null, B.get(k) ?? null, C.get(k) ?? null, 'color'); if (v) r.push([k, v]); } return r; };
  const def = async (x, p, q, id) => {
    let mesh; if (J(p.mesh) === J(q.mesh) || J(x.mesh) === J(q.mesh)) mesh = p.mesh; else if (J(x.mesh) === J(p.mesh)) mesh = q.mesh;
    else {
      let r; if (geometry === 'rule') { r = await mergeDefinition(x.mesh, p.mesh, q.mesh, () => 'mine', 'checks'); if (!r.ok) throw new Question('the kernel would not join the solids'); if (r.questions.length) throw new Question(r.questions.map((z) => z.why).join(', ')); }
      else { r = geometry === 'rerun' ? await K.reconcile(...full(id)) : await K.reconcile(x.mesh, p.mesh, q.mesh, { rerun: false }); if (!r.ok) throw new Question('the kernel has conflicts: ' + [...new Set(r.conflicts.map((c) => c.kind))].join(' ')); renamed = r.renamed ?? {}; if (geometry === 'rerun' && !r.ran?.length) throw new Question('not run again'); }
      const { format, formatVersion, mesh: recs } = K.saveModel(r.model); mesh = { format, formatVersion, mesh: recs };
    }
    const c = new Map(colors(x.colors, p.colors, q.colors)); const there = new Set(mesh.mesh.faces.map((f) => f.id));
    if (carry) for (const [f, from] of carry(id)) if (there.has(f) && !c.has(f) && c.has(from)) c.set(f, c.get(from)); // D010: a piece takes the color of its source
    return { ...p, mesh, colors: [...c].filter(([f]) => there.has(f)), ...(x.name !== undefined && { name: three(x.name, p.name, q.name, 'name') }) };
  };
  out.root = await def(b.root, m.root, y.root, 'root');
  const by = (l) => new Map(l.map((e) => [e.id, e])), [bi, mi, yi] = [b, m, y].map((d) => by(d.insts)), [bd, md, yd] = [b, m, y].map((d) => by(d.defs));
  const defs = []; for (const id of new Set([...bd.keys(), ...md.keys(), ...yd.keys()])) { const [x, p, q] = [bd, md, yd].map((l) => l.get(id)); if (!x) defs.push(p ?? q); else if (p && q) defs.push(await def(x, p, q, id)); else { const left = p ?? q; if (left && J(left) !== J(x)) throw new Question('a group is gone on one side and changed on the other'); if (left) defs.push(left); } }
  const insts = []; for (const id of new Set([...bi.keys(), ...mi.keys(), ...yi.keys()])) { const [x, p, q] = [bi, mi, yi].map((l) => l.get(id)); if (!x) insts.push(p ?? q); else if (p && q) insts.push({ id, defId: three(x.defId, p.defId, q.defId, 'definition of a copy'), matrix: three(x.matrix, p.matrix, q.matrix, 'place') }); else { const left = p ?? q; if (left) { const dx = bd.get(x.defId), dl = (p ? md : yd).get(left.defId); if (J(left) !== J(x) || J(dx) !== J(dl)) throw new Question('erased on one side, changed on the other'); } } }
  const used = new Set(insts.map((i) => i.defId)); out.defs = defs.filter((d) => used.has(d.id)); out.insts = insts;
  const names = new Set(); for (const d of out.defs) { let n = d.name, k = 2; while (names.has(n)) n = `${d.name} ${k++}`; d.name = n; names.add(n); }
  for (const i of insts) if (!out.defs.some((d) => d.id === i.defId)) throw new Question('a definition is missing');
  return JSON.stringify(out);
}
