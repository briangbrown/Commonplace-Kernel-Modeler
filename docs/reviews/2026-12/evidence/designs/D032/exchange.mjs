// Can a solid be replaced by the other side's version with public verbs: erase it, then unite with their solid alone?
// Which ids does the result hold, and what does `unite` say each face came from?
import { K, newModel, must, save, open, stored, box, pick, push, windowFront, facts, idsOf } from './lib.mjs';
const top = (m, x, y) => pick(m, [x, y, 50], [0, 0, -1]);
const bodies = (m) => { const q = K.query(m); return q.bodies().map((b) => ({ id: b.id, faces: [...(b.faceIds ?? b.faces ?? [])] })); };
const edgesOf = (m, faces) => { const q = K.query(m); return [...new Set(faces.flatMap((f) => q.face(f).edges ?? q.face(f).edgeIds ?? []))]; };
const only = async (doc, keep) => { const m = open(doc); const drop = bodies(m).filter((b) => !keep(b)).flatMap((b) => b.faces); if (drop.length) must(await K.erase(m, { entityIds: edgesOf(m, drop) }), 'erase others'); return m; };
async function replace(name, build, f, g, inBase, exact = true) {
  const m0 = newModel(); await build(m0); const B = save(m0);
  const baseFaces = new Set(bodies(open(B)).filter((b) => inBase(open(B), b)).flatMap((b) => b.faces));
  const mine = open(B); await f(mine); const theirs = open(B); await g(theirs);
  const dm = stored(save(mine)), dy = stored(save(theirs));
  const hit = (b) => b.faces.some((x) => baseFaces.has(x));
  const t0 = performance.now();
  const out = await only(dm, (b) => !hit(b));                      // mine without the solid
  const solid = await only(dy, hit);                                // their solid alone
  const before = facts(out);
  const r = before.faces ? await K.unite(out, { other: solid }, { exactOnly: exact }) : { ok: true, became: { faces: [] }, only: true };
  const ms = performance.now() - t0;
  const have = [...idsOf(save(r.only ? solid : out).mesh)], known = new Set([...idsOf(dm.mesh), ...idsOf(dy.mesh)]);
  const solidFaces = bodies(solid).flatMap((b) => b.faces);
  const q = K.query(r.only ? solid : out);
  console.log(`## ${name}: ${r.ok ? JSON.stringify(facts(r.only ? solid : out)) : 'refused ' + r.error.code}; ${ms.toFixed(0)} ms; ids not on either side ${have.filter((i) => !known.has(i)).length} of ${have.length}; their ${solidFaces.length} faces kept by id ${solidFaces.filter((x) => { try { return q.kindOf(x) === 'face' } catch { return false } }).length}; lineage lines ${r.became?.faces?.length ?? '-'} with an origin in theirs ${(r.became?.faces ?? []).filter((l) => l.fromOther?.length).length}`);
}
const three = async (m) => { for (const x of [0, 5, 10]) await box(m, x, 0, 0, 4, 3, 2.5); };
const at = (x) => (m, b) => b.faces.includes(top(m, x, 1));
await replace('three equal boxes; mine pushes the first, theirs has a window in the last', three, (m) => push(m, top(m, 1, 1), 0.5), (m) => windowFront(m, 11), at(11));
await replace('three equal boxes; both cut windows in the first; take theirs', three, (m) => windowFront(m, 0.3), (m) => windowFront(m, 2.5), at(1));
await replace('touching boxes (5 apart becomes shared wall): take theirs', async (m) => { await box(m, 0, 0, 0, 4, 3, 2.5); await box(m, 10, 0, 0, 4, 3, 2.5); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, pick(m, [50, 1, 1], [-1, 0, 0]), 1), at(11));
