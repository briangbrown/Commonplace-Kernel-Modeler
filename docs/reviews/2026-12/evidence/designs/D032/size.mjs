// How long the record merge and the comparison take on the stored form, by size. Medians of 3 after one warm-up.
import { readFileSync } from 'node:fs';
import { K, newModel, must, save, open, stored, box, pick, push, rect, facts } from './lib.mjs';
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const timed = async (f) => { const t = performance.now(); const r = await f(); return [performance.now() - t, r]; };
const clone = (x) => JSON.parse(JSON.stringify(x));
async function measure(name, base, f, g) {
  const mine = open(base); await f(mine); const yours = open(base); await g(yours);
  const b = stored(base), m = stored(save(mine)), y = stored(save(yours));
  const T = [], D = []; let r, d;
  for (let i = 0; i < 4; i++) { let t; [t, r] = await timed(() => K.reconcile(clone(b), clone(m), clone(y))); T.push(t); [t, d] = await timed(async () => K.diff(b, m)); D.push(t); }
  const kinds = {}; for (const l of d.faces) kinds[l.kind] = (kinds[l.kind] || 0) + 1;
  console.log(JSON.stringify({ name, faces: b.mesh.faces.length, bytes: JSON.stringify(b).length, merge: r.ok ? 'clean' : r.conflicts.map((c) => c.kind).join(','), mergeMs: +med(T.slice(1)).toFixed(0), diffMs: +med(D.slice(1)).toFixed(1), diffFaces: kinds, result: r.ok ? facts(r.model) : null }));
}
const boxes = async (n) => { const m = newModel(); for (let i = 0; i < n; i++) await box(m, (i % 40) * 3, Math.floor(i / 40) * 3, 0, 2, 2, 2); return save(m); };
const first = (m) => pick(m, [1, 1, 50], [0, 0, -1]), last = (m, n) => pick(m, [((n - 1) % 40) * 3 + 1, Math.floor((n - 1) / 40) * 3 + 1, 50], [0, 0, -1]);
for (const n of [17, 167, 400, 1600]) { const t = performance.now(); const b = await boxes(n); console.error(`built ${n} boxes in ${((performance.now() - t) / 1000).toFixed(1)} s`); await measure(`${n} boxes, one pushed on each side`, b, (m) => push(m, first(m), 0.5), (m) => push(m, last(m, n), 0.5)); }
for (const n of [24, 249]) {
  const b = JSON.parse(readFileSync(`${import.meta.dirname}/../../review/COLLAB/e6-wall-${n}.json`, 'utf8'));
  const q = K.query(open(b)); const box3 = b.mesh.vertices.map((v) => v.position ?? v.p ?? [v.x, v.y, v.z]);
  const zs = box3.map((p) => Array.isArray(p) ? p[2] : p.z), xs = box3.map((p) => Array.isArray(p) ? p[0] : p.x);
  const X = Math.max(...xs), Z = Math.max(...zs);
  console.error(`wall ${n}: x to ${X}, z to ${Z}`);
  const recess = async (m, x) => { const r = await rect(m, [[x, 0, 0.05], [x + 0.1, 0, 0.05], [x + 0.1, 0, 0.3], [x, 0, 0.3]]); await push(m, r.created.faces[0], -0.05); };
  await measure(`wall with ${n} recesses, top pushed on one side, a recess on the other`, b, (m) => push(m, pick(m, [X / 2, 0.1, 50], [0, 0, -1]), 0.5), (m) => recess(m, 0.05));
  await measure(`wall with ${n} recesses, one more on each side`, b, (m) => recess(m, 0.05), (m) => recess(m, 0.2));
}
