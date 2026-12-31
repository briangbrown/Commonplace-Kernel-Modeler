// A prototype of the rule for one definition that both sides changed. Public kernel calls only.
//   a solid changed, added or erased by one side        -> that side's solid, whole
//   changed by both, no face changed by both             -> `reconcile` on that solid alone; accepted if it settles, `validate` is clean and no face passes through another
//   changed by both, a face changed by both, or refused  -> a question: mine or theirs, whole
import { K, must, save, open, stored, facts } from './lib.mjs';
import { bodies, edgesOf, only } from './lib-exchange.mjs';
const boxOf = (pts) => [0, 1, 2].map((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))]);
const meet = (a, b) => a.every((r, i) => r[0] <= b[i][1] + 1e-6 && b[i][0] <= r[1] + 1e-6);
// D009's crossing test, on the faces in `touched`: an edge that passes through the inside of a face it shares no corner with.
export function crossings(m, touched) {
  const q = K.query(m); let n = 0;
  for (const b of bodies(m)) {
    const F = b.map((f) => { const r = q.face(f); const vs = [...r.outline, ...(r.holes ?? r.inner ?? []).flatMap((h) => [...h])]; return { f, vs: new Set(vs), box: boxOf(vs.map((v) => q.position(v))), edges: r.edges ?? r.edgeIds ?? [] }; });
    const seen = new Set();
    for (const a of F) for (const e of a.edges) { if (seen.has(e)) continue; seen.add(e); const ends = q.edge(e); const vs = ends.vertices ?? ends.ends ?? [ends.start, ends.end]; const P = vs.map((v) => typeof v === 'string' ? q.position(v) : v); if (P.some((p) => !p)) continue; const eb = boxOf(P);
      for (const g of F) { if (!touched.has(a.f) && !touched.has(g.f)) continue; if (vs.some((v) => g.vs.has(v)) || !meet(eb, g.box)) continue; const r = q.intersectEdgeFace(e, g.f); for (const p of r?.points ?? []) { const at = p.point ?? p.position; if (!p.inside || p.tangent || !at) continue; if (P.some((x) => Math.hypot(...[0, 1, 2].map((i) => x[i] - at[i])) < 1e-6)) continue; n++; } } }
  }
  return n;
}
// The largest distance from a corner of a face to that face's own surface, over the faces in `touched`.
export function offSurface(m, touched) { const q = K.query(m); let worst = 0; for (const f of bodies(m).flat()) { if (!touched.has(f)) continue; const r = q.face(f); for (const v of [...r.outline, ...(r.holes ?? r.inner ?? []).flatMap((h) => [...h])]) { const at = q.tangentPlane(f, q.position(v)) ?? null; if (at) worst = Math.max(worst, at.distance ?? 0); } } return worst; }
export async function mergeDefinition(B, M, Y, choose, rule = 'ids') {
  const [bb, mb, yb] = [B, M, Y].map((d) => bodies(open(d))); const changed = (d) => new Set(K.diff(B, d).faces.filter((l) => l.kind === 'kept' || l.kind === 'removed').map((l) => l.face)); const cm = changed(M), cy = changed(Y);
  // Solids that share a face id are one: what a side joined or split stays together.
  const groups = []; for (const [from, list] of [['b', bb], ['m', mb], ['y', yb]]) for (const b of list) { const hit = groups.filter((g) => b.some((f) => g.ids.has(f))); const g = { ids: new Set(b), b: [], m: [], y: [] }; g[from].push(b); for (const h of hit) { h.ids.forEach((i) => g.ids.add(i)); for (const k of ['b', 'm', 'y']) g[k].push(...h[k]); groups.splice(groups.indexOf(h), 1); } groups.push(g); }
  const take = [], questions = [], merged = []; let auto = 0;
  for (const g of groups) {
    const base = g.b.flat(), a = base.some((f) => cm.has(f)) || !base.length && g.m.length, c = base.some((f) => cy.has(f)) || !base.length && g.y.length;
    if (!c) continue; if (!a) { take.push(g); auto++; continue; }
    const inG = (x) => x.some((f) => g.ids.has(f)); let why = null;
    if (rule === 'ids' && base.some((f) => cm.has(f) && cy.has(f))) why = 'same face';
    else if (!g.m.length || !g.y.length) why = 'erased and changed';
    else { const alone = await Promise.all([B, M, Y].map(async (d) => stored(save(await only(d, inG))))); const r = await K.reconcile(...alone); if (!r.ok) why = 'refused: ' + [...new Set(r.conflicts.map((x) => x.kind + (x.field ? '/' + x.field : '')))].join(' '); else if (K.validate(r.model).problems.length) why = 'invalid'; else if (rule === 'checks' && offSurface(r.model, new Set([...cm, ...cy, ...bodies(r.model).flat().filter((f) => !base.includes(f))])) > 1e-6) why = 'a corner off its surface'; else if (crossings(r.model, new Set([...cm, ...cy, ...bodies(r.model).flat().filter((f) => !base.includes(f))]))) why = 'faces pass through each other'; else { merged.push({ g, model: r.model }); } }
    if (why) { questions.push({ g, why }); if (choose(g, why) === 'theirs') take.push(g); }
  }
  const out = await only(M, (x) => ![...take, ...merged.map((x) => x.g)].some((g) => x.some((f) => g.ids.has(f)))); let first = true, code = null, model = out;
  const add = async (other) => { if (!bodies(other).length) return; if (!bodies(model).length) { model = other; return; } const r = await K.unite(model, { other }, { exactOnly: true }).catch((e) => ({ ok: false, error: { code: 'threw' } })); if (!r.ok) code = r.error.code; };
  if (take.length) await add(await only(Y, (x) => take.some((g) => x.some((f) => g.ids.has(f)))));
  for (const x of merged) await add(x.model);
  return { ok: !code, code, model, questions, merged: merged.length, auto };
}
