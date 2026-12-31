// A choice per solid, made with public verbs only: take the disputed solid out of the base and of the side not chosen,
// then merge the records. The chosen side's solid is then an addition of that side and has no conflict.
import { K, newModel, must, save, open, stored, canon, box, pick, push, windowFront, facts, idsOf } from './lib.mjs';
const line = async (m, a, b) => must(await K.draw.line(m, { points: [a, b] }), 'line');
const base0 = newModel(); await box(base0, 0, 0, 0, 4, 3, 2.5); await box(base0, 10, 0, 0, 2, 2, 2); await box(base0, 20, 0, 0, 1, 1, 1);
const B = save(base0);
const top = (m, x = 2, y = 1.5) => pick(m, [x, y, 50], [0, 0, -1]);
const bodyRec = (q, b) => ({ id: b.id, faces: b.faceIds ?? b.faces ?? [] });
const show = (r) => r.ok ? JSON.stringify(facts(r.model)) : `refused ${JSON.stringify(r.conflicts.map((c) => c.kind))}`;
// every face and edge of the bodies that hold one of `faces`
async function without(doc, faces) {
  const m = open(doc), q = K.query(m); const set = new Set(faces);
  const hit = q.bodies().map((b) => bodyRec(q, b)).filter((b) => b.faces.some((f) => set.has(f)));
  const ids = new Set(); for (const b of hit) for (const f of b.faces) for (const e of (q.face(f).edges ?? q.face(f).edgeIds ?? [])) ids.add(e);
  const gone = hit.flatMap((b) => b.faces);
  if (ids.size) must(await K.erase(m, { entityIds: [...ids] }), 'erase body');
  return { doc: stored(save(m)), gone, left: facts(m) };
}
const S = {
  'two windows apart': [(m) => windowFront(m, 0.3), (m) => windowFront(m, 2.5)],
  'two windows overlapping': [(m) => windowFront(m, 1), (m) => windowFront(m, 1.5)],
  'two lines apart': [(m) => line(m, [1, 0, 2.5], [1, 3, 2.5]), (m) => line(m, [3, 0, 2.5], [3, 3, 2.5])],
  'two lines crossing': [(m) => line(m, [2, 0, 2.5], [2, 3, 2.5]), (m) => line(m, [0, 1.5, 2.5], [4, 1.5, 2.5])],
  'top lowered, line across': [(m) => push(m, top(m), -1), (m) => line(m, [2, 0, 2.5], [2, 3, 2.5])],
  'same face +1, +0.5': [(m) => push(m, top(m), 1), (m) => push(m, top(m), 0.5)],
  'shared corners': [(m) => push(m, top(m), 1), (m) => push(m, pick(m, [5, 1.5, 1], [-1, 0, 0]), 1)],
};
for (const [name, [f, g]] of Object.entries(S)) {
  const mine = open(B); await f(mine); await push(mine, top(mine, 11, 1), 1);            // mine also changes the second box
  const yours = open(B); await g(yours); await push(yours, top(yours, 20.5, 0.5), 1);    // theirs also changes the third
  const b = stored(B), dm = stored(save(mine)), dy = stored(save(yours));
  const first = await K.reconcile(b, dm, dy);
  const faces = [...new Set(first.regions.flatMap((r) => r.faces))];
  // grow to every face of the base bodies in dispute, so that pieces made on either side are found by the ids they share
  const qb = K.query(open(b)); const dispute = qb.bodies().map((x) => bodyRec(qb, x)).filter((x) => x.faces.some((id) => faces.includes(id))).flatMap((x) => x.faces);
  console.log(`## ${name}: first merge ${show(first)}; faces in dispute ${faces.length}, of the solid ${dispute.length}; mine ${facts(mine).vol}, theirs ${facts(yours).vol}`);
  const b2 = await without(b, dispute);
  for (const side of ['mine', 'theirs']) {
    const cut = await without(side === 'mine' ? dy : dm, dispute);
    const r = side === 'mine' ? await K.reconcile(b2.doc, dm, cut.doc) : await K.reconcile(b2.doc, cut.doc, dy);
    let ids = '';
    if (r.ok) { const have = idsOf(save(r.model).mesh); const src = idsOf((side === 'mine' ? dm : dy).mesh); ids = ` new ids ${[...have].filter((i) => !idsOf(dm.mesh).has(i) && !idsOf(dy.mesh).has(i)).length}`; }
    console.log(`   take ${side.padEnd(6)}: ${show(r)}${ids}`);
  }
}
