import { K, newModel, must, save, open, stored, withLineage, canon, box, pick, push, rect, windowFront, facts, idsOf } from './lib.mjs';
const line = async (m, a, b) => must(await K.draw.line(m, { points: [a, b] }), 'line');
const move = async (m, faceId, d) => { const q = K.query(m); const body = q.bodies().find((b) => (b.faceIds ?? b.faces ?? []).includes(faceId)); return must(await K.transformEntities(m, { entityIds: body.faceIds ?? body.faces, matrix: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, d[0],d[1],d[2],1] } }), 'move'); };
// base A: one box 4 x 3 x 2.5. base B: two boxes apart.
const one = newModel(); await box(one, 0, 0, 0, 4, 3, 2.5);
const two = newModel(); await box(two, 0, 0, 0, 4, 3, 2.5); await box(two, 10, 0, 0, 2, 2, 2);
const A = save(one), B = save(two);
const top = (m, x = 2, y = 1.5) => pick(m, [x, y, 50], [0, 0, -1]);
const S = {
  'two solids, one pushed on each side': [B, (m) => push(m, top(m), 1), (m) => push(m, top(m, 11, 1), 1), 30 + 8 + 12 + 4],
  'each side adds a box apart': [A, (m) => box(m, 10, 0, 0, 1, 1, 1), (m) => box(m, 20, 0, 0, 1, 1, 1), 32],
  'top pushed, bottom pushed': [A, (m) => push(m, top(m), 1), (m) => push(m, pick(m, [2, 1.5, -50], [0, 0, 1]), 1), 4 * 3 * 4.5],
  'top pushed, side pushed (shared corners)': [A, (m) => push(m, top(m), 1), (m) => push(m, pick(m, [50, 1.5, 1], [-1, 0, 0]), 1), 5 * 3 * 3.5],
  'window in the front, round recess in the right side': [A, (m) => windowFront(m, 1), async (m) => { const f = pick(m, [50, 1.5, 1], [-1, 0, 0]); const d = must(await K.draw.circle(m, { center: [4, 1.5, 1.25], radius: 0.4, normal: [1, 0, 0], hostFaceId: f }), 'circle'); await push(m, d.created.faces[0], -0.1); }, 30 - 0.2 - Math.PI * 0.16 * 0.1],
  'two windows in one wall, apart': [A, (m) => windowFront(m, 0.3), (m) => windowFront(m, 2.5), 30 - 0.4],
  'two windows in one wall, overlapping': [A, (m) => windowFront(m, 1), (m) => windowFront(m, 1.5), null],
  'the same face pushed +1 and +0.5': [A, (m) => push(m, top(m), 1), (m) => push(m, top(m), 0.5), null],
  'the same face pushed +1 by both': [A, (m) => push(m, top(m), 1), (m) => push(m, top(m), 1), 4 * 3 * 3.5],
  'solid erased, its top pushed': [B, async (m) => { const f = top(m, 11, 1); const q = K.query(m); const b = q.bodies().find((b) => (b.faceIds ?? b.faces ?? []).includes(f)); const ids = b.faceIds ?? b.faces; const edges = [...new Set(ids.flatMap((x) => { const r = q.face(x); return (r.edges ?? r.edgeIds ?? []); }))]; must(await K.erase(m, { entityIds: edges.length ? edges : ids }), 'erase'); }, (m) => push(m, top(m, 11, 1), 1), null],
  'top lowered, line drawn across it': [A, (m) => push(m, top(m), -1), (m) => line(m, [2, 0, 2.5], [2, 3, 2.5]), 4 * 3 * 1.5],
  'two lines across one top, apart': [A, (m) => line(m, [1, 0, 2.5], [1, 3, 2.5]), (m) => line(m, [3, 0, 2.5], [3, 3, 2.5]), 30],
  'two lines across one top, crossing': [A, (m) => line(m, [2, 0, 2.5], [2, 3, 2.5]), (m) => line(m, [0, 1.5, 2.5], [4, 1.5, 2.5]), 30],
  'solid moved, its top pushed': [B, (m) => move(m, top(m, 11, 1), [5, 0, 0]), (m) => push(m, top(m, 11, 1), 1), 30 + 12],
  'line on the top, window in the front': [A, (m) => line(m, [2, 0, 2.5], [2, 3, 2.5]), (m) => windowFront(m, 0.5), 29.8],
};
const kinds = (c) => { const o = {}; for (const x of c) o[x.kind] = (o[x.kind] || 0) + 1; return Object.entries(o).map(([k, n]) => `${k}:${n}`).join(' ') || '-'; };
const run = async (b, m, y, opt) => { try { return await K.reconcile(b, m, y, opt); } catch (e) { return { threw: e.message.slice(0, 120), ok: false, conflicts: [], regions: [], ran: [] }; } };
for (const [name, [base, f, g, want]] of Object.entries(S)) {
  let mine, yours;
  try { mine = open(base); await f(mine); yours = open(base); await g(yours); } catch (e) { console.log(`## ${name}\n   setup failed: ${e.message}`); continue; }
  const dm = save(mine), dy = save(yours);
  const sb = stored(base), sm = stored(dm), sy = stored(dy);
  console.log(`## ${name}  (mine ${facts(mine).vol}, theirs ${facts(yours).vol}, wanted ${want == null ? 'a choice' : +want.toFixed(6)})`);
  const show = (tag, r) => console.log(`   ${tag.padEnd(26)} ok ${String(r.ok).padEnd(5)} ran ${r.ran.length} conflicts ${kinds(r.conflicts)} regions ${r.regions.length}${r.ok ? ' -> ' + JSON.stringify(facts(r.model)) : ''}${r.threw ? ' THREW ' + r.threw : ''}`);
  show('edits run again (default)', await run(base, dm, dy));
  const L = await run(base, withLineage(dm, base), withLineage(dy, base)); show('stored + lineage', L);
  const C = await run(sb, sm, sy); show('stored form only', C);
  const D = await run(sb, sy, sm);
  if (C.ok && D.ok) {
    const a = save(C.model), b = save(D.model);
    const all = new Set([...idsOf(dm.mesh), ...idsOf(dy.mesh)]);
    console.log(`   swapped sides: equal records ${canon(a.mesh) === canon(b.mesh)}, new ids ${[...idsOf(a.mesh)].filter((i) => !all.has(i)).length}, renamed ${Object.keys(C.renamed).length}`);
  } else if (C.ok !== D.ok) console.log(`   swapped sides DIFFER: ${C.ok} / ${D.ok}`);
  for (const [tag, R, x, p, q] of [['lineage', L, base, withLineage(dm, base), withLineage(dy, base)], ['stored', C, sb, sm, sy]]) if (!R.ok && R.regions.length) for (const side of ['mine', 'yours']) { const r = await run(x, p, q, { picks: R.regions.map((region) => ({ region, side })) }); show(`  ${tag}, pick ${side}`, r); }
}
