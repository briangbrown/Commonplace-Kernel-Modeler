// Does the merge of stored forms ever answer "clean" with a wrong model? Both sides cut one face in ways that touch different fields of its record.
import { K, newModel, must, save, open, stored, withLineage, box, pick, push, rect, windowFront, facts } from './lib.mjs';
const line = async (m, a, b) => must(await K.draw.line(m, { points: [a, b] }), 'line');
const m0 = newModel(); await box(m0, 0, 0, 0, 4, 3, 2.5); const B = save(m0);
const outline = async (m, x, z = 1) => rect(m, [[x, 0, z], [x + 0.8, 0, z], [x + 0.8, 0, z + 0.8], [x, 0, z + 0.8]]);
// every hole of every face must lie inside that face's outline (front wall only, y = 0)
function holesInside(m) { const q = K.query(m); let bad = 0, holes = 0; for (const b of q.bodies()) for (const f of (b.faceIds ?? b.faces ?? [])) { const r = q.face(f); const hs = r.holes ?? r.inner ?? []; if (!hs.length) continue; const P = (v) => q.position(v); const o = (r.outline).map(P); if (o.some((p) => Math.abs(p[1]) > 1e-9)) continue; const xs = o.map((p) => p[0]), zs = o.map((p) => p[2]); for (const h of hs) { holes++; for (const v of h) { const p = P(v); if (p[0] < Math.min(...xs) - 1e-9 || p[0] > Math.max(...xs) + 1e-9 || p[2] < Math.min(...zs) - 1e-9 || p[2] > Math.max(...zs) + 1e-9) { bad++; break; } } } } return { holes, bad }; }
const area = (m) => { const q = K.query(m); let s = 0; for (const b of q.bodies()) for (const f of (b.faceIds ?? b.faces ?? [])) s += q.face(f).area ?? 0; return +s.toFixed(6); };
const S = {
  'window outline left, wall divided at the middle': [(m) => outline(m, 0.5), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window outline right, wall divided at the middle': [(m) => outline(m, 2.6), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window pushed in left, wall divided': [(m) => windowFront(m, 0.5), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window pushed in right, wall divided': [(m) => windowFront(m, 2.6), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window across the dividing line': [(m) => windowFront(m, 1.5), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window in the front, front wall pushed out': [(m) => windowFront(m, 1), (m) => push(m, pick(m, [2, -50, 1], [0, 1, 0]), 0.5)],
  'window in the front, right side pushed in past it': [(m) => windowFront(m, 2.6), (m) => push(m, pick(m, [50, 1.5, 1], [-1, 0, 0]), -1)],
  'window in the front, top lowered through it': [(m) => windowFront(m, 1), (m) => push(m, pick(m, [2, 1.5, 50], [0, 0, -1]), -1)],
  'post added on the roof, roof raised': [async (m) => { const r = await rect(m, [[1, 1, 2.5], [2, 1, 2.5], [2, 2, 2.5], [1, 2, 2.5]]); await push(m, r.created.faces[0], 1); }, (m) => push(m, pick(m, [0.2, 0.2, 50], [0, 0, -1]), 0.5)],
};
for (const [name, [f, g]] of Object.entries(S)) {
  const mine = open(B); await f(mine); const theirs = open(B); await g(theirs); const dm = save(mine), dy = save(theirs);
  const say = (r) => r.ok ? `clean ${JSON.stringify({ ...facts(r.model), area: area(r.model), ...holesInside(r.model) })}` : `asks (${[...new Set(r.conflicts.map((c) => c.kind))].join(', ')})`;
  const t = async (a, b, c, o) => { try { return say(await K.reconcile(a, b, c, o)); } catch (e) { return 'threw ' + e.message.slice(0, 100); } };
  const sm = stored(dm), sy = stored(dy), sb = stored(B);
  const da = K.diff(sb, sm).faces.filter((l) => l.kind === 'kept' || l.kind === 'removed').map((l) => l.face), db = new Set(K.diff(sb, sy).faces.filter((l) => l.kind === 'kept' || l.kind === 'removed').map((l) => l.face));
  console.log(`## ${name}\n   stored only:    ${await t(sb, sm, sy)}\n   swapped:        ${await t(sb, sy, sm)}\n   with lineage:   ${await t(B, withLineage(dm, B), withLineage(dy, B))}\n   edits again:    ${await t(B, dm, dy)}\n   base faces changed on both sides, by id: ${da.filter((x) => db.has(x)).length}`);
}
