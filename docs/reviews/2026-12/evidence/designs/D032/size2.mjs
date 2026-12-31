// Times on the stored form: compare, record merge, and exchange of one solid. node size2.mjs <67|400|1600>. Medians of 3 after one warm-up, except where one run is stated.
import { readFileSync } from 'node:fs';
import { K, must, save, open, stored, box, pick, push, facts, idsOf } from './lib.mjs';
const n = +process.argv[2];
const b = stored(JSON.parse(readFileSync(`${import.meta.dirname}/../D008/site/m${n}.json`, 'utf8')));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const clone = (x) => JSON.parse(JSON.stringify(x));
const at = (i) => [(i % 40) * 2 + 0.5, Math.floor(i / 40) * 2 + 0.5];
const top = (m, i) => pick(m, [...at(i), 50], [0, 0, -1]);
const bodies = (m) => K.query(m).bodies().map((x) => [...(x.faceIds ?? x.faces ?? [])]);
const edgesOf = (m, faces) => { const q = K.query(m); return [...new Set(faces.flatMap((f) => q.face(f).edges ?? q.face(f).edgeIds ?? []))]; };
let t = performance.now(); const mine = open(b); const loadMs = performance.now() - t; await push(mine, top(mine, 10), 0.5);
const theirs = open(b); await push(theirs, top(theirs, n - 1), 0.5);
const m = stored(save(mine)), y = stored(save(theirs));
const M = [], D = [], V = []; let r, d;
for (let i = 0; i < 4; i++) { const [x1, x2, x3] = [clone(b), clone(m), clone(y)]; t = performance.now(); r = await K.reconcile(x1, x2, x3); M.push(performance.now() - t); t = performance.now(); d = K.diff(b, m); D.push(performance.now() - t); }
if (r.ok) for (let i = 0; i < 3; i++) { t = performance.now(); K.validate(r.model); V.push(performance.now() - t); }
// their pushed solid brought over with public verbs: load mine, erase the solid, take it alone from theirs, unite
t = performance.now(); const out = open(m); const f0 = top(out, n - 1); const body = bodies(out).find((x) => x.includes(f0)); must(await K.erase(out, { entityIds: edgesOf(out, body) }), 'erase'); const eraseMs = performance.now() - t;
// their solid alone: only its own faces are kept
t = performance.now(); const solid = open(y); const drop = bodies(solid).filter((x) => !x.includes(f0)).flat(); must(await K.erase(solid, { entityIds: edgesOf(solid, drop) }), 'erase others'); const aloneMs = performance.now() - t;
t = performance.now(); const u = await K.unite(out, { other: solid }, { exactOnly: true }); const uniteMs = performance.now() - t;
console.log(JSON.stringify({ boxes: n, faces: b.mesh.faces.length, mb: +(JSON.stringify(b).length / 1e6).toFixed(2), loadMs: +loadMs.toFixed(0), merge: r.ok ? facts(r.model) : r.conflicts.map((c) => c.kind + ':' + c.field), mergeMs: +med(M.slice(1)).toFixed(0), diffMs: +med(D.slice(1)).toFixed(0), diffLines: d.faces.length, validateMs: V.length ? +med(V).toFixed(0) : null, exchange: u.ok ? facts(out) : u.error.code, loadAndEraseMs: +eraseMs.toFixed(0), aloneMs: +aloneMs.toFixed(0), uniteMs: +uniteMs.toFixed(0) }));
