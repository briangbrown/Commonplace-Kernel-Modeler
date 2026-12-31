// "Combine": what either side removed is gone, what either side added is there. Exact Booleans on state alone.
import { readFileSync } from 'node:fs';
import { K, newModel, must, save, open, stored, box, pick, push, rect, windowFront, facts, idsOf } from './lib.mjs';
const line = async (m, a, b) => must(await K.draw.line(m, { points: [a, b] }), 'line');
const bool = async (verb, a, other) => K[verb](a, { other }, { exactOnly: true }).catch((e) => ({ ok: false, error: { code: 'threw: ' + e.message.slice(0, 60) } }));
async function combine(B, dm, dy) {
  const t = performance.now(); const log = [];
  const removed = open(B), r1 = await bool('subtract', removed, open(dy)); const added = open(dy), r2 = await bool('subtract', added, open(B)); const out = open(dm);
  for (const [r, s, verb] of [[r1, removed, 'subtract'], [r2, added, 'unite']]) { if (!r.ok) { if (r.error.code !== 'empty-result') log.push(r.error.code); continue; } const x = await bool(verb, out, s); if (!x.ok) log.push(verb + ' ' + x.error.code); }
  return { ms: performance.now() - t, log, out };
}
const m0 = newModel(); await box(m0, 0, 0, 0, 4, 3, 2.5); const B = stored(save(m0)); const roof = (m) => pick(m, [0.2, 0.2, 50], [0, 0, -1]);
const S = {
  'two windows apart, want 29.6': [(m) => windowFront(m, 0.3), (m) => windowFront(m, 2.5)],
  'two windows overlapping, want 29.7': [(m) => windowFront(m, 1), (m) => windowFront(m, 1.5)],
  'window through the wall line, divided wall, want 29.8': [(m) => windowFront(m, 2.6), (m) => line(m, [2, 0, 0], [2, 0, 2.5])],
  'window in the front, front pushed out, want 34.3 or 34.8': [(m) => windowFront(m, 1), (m) => push(m, pick(m, [2, -50, 1], [0, 1, 0]), 0.5)],
  'post on the roof, roof raised, want 36.5 or 37': [async (m) => { const r = await rect(m, [[1, 1, 2.5], [2, 1, 2.5], [2, 2, 2.5], [1, 2, 2.5]]); await push(m, r.created.faces[0], 1); }, (m) => push(m, roof(m), 0.5)],
  'top lowered 1, window in the front': [(m) => windowFront(m, 1), (m) => push(m, roof(m), -1)],
  'same face +1 and +0.5': [(m) => push(m, roof(m), 1), (m) => push(m, roof(m), 0.5)],
};
for (const [name, [f, g]] of Object.entries(S)) {
  const mine = open(B); await f(mine); const theirs = open(B); await g(theirs); const dm = stored(save(mine)), dy = stored(save(theirs));
  const a = await combine(B, dm, dy), c = await combine(B, dy, dm); const src = new Set([...idsOf(dm.mesh), ...idsOf(dy.mesh)]); const ids = [...idsOf(save(a.out).mesh)];
  console.log(`## ${name}: ${JSON.stringify(facts(a.out))} ${a.log.join('; ')} | swapped ${JSON.stringify(facts(c.out))} ${c.log.join('; ')} | new ids ${ids.filter((i) => !src.has(i)).length} of ${ids.length}`);
}
for (const n of [24, 249]) { const W = stored(JSON.parse(readFileSync(`${import.meta.dirname}/../../review/COLLAB/e6-wall-${n}.json`, 'utf8')));
  const recess = async (m, x) => { const r = await rect(m, [[x, 0, 0.05], [x + 0.1, 0, 0.05], [x + 0.1, 0, 0.3], [x, 0, 0.3]]); await push(m, r.created.faces[0], -0.05); };
  const mine = open(W); await recess(mine, 0.05); const theirs = open(W); await recess(theirs, 0.2); const v0 = facts(open(W)).vol;
  const a = await combine(W, stored(save(mine)), stored(save(theirs))); console.log(`## wall, ${W.mesh.faces.length} faces, one more recess on each side: base ${v0}, want ${(v0 - 2 * 0.1 * 0.25 * 0.05).toFixed(6)}, got ${JSON.stringify(facts(a.out))} ${a.log.join('; ')} in ${a.ms.toFixed(0)} ms`); }
