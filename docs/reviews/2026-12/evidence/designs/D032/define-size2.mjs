// The prototype at size. One warm-up, then the median of three. node define-size.mjs <67|400|1600|wall>
import { readFileSync } from 'node:fs';
import { K, must, save, open, stored, pick, push, rect, facts } from './lib.mjs'; import { mergeDefinition } from './define.mjs';
const W = import.meta.dirname + '/../../'; const arg = process.argv[2]; const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const load = (f) => stored(JSON.parse(readFileSync(W + f, 'utf8')));
async function run(name, B, f, g, want) { const mine = open(B); await f(mine); const theirs = open(B); await g(theirs); const dm = stored(save(mine)), dy = stored(save(theirs)); const T = []; let r; for (let i = 0; i < 4; i++) { const t = performance.now(); r = await mergeDefinition(B, dm, dy, () => 'theirs', 'checks'); T.push(performance.now() - t); }
  console.log(JSON.stringify({ name, faces: B.mesh.faces.length, ms: Math.round(med(T.slice(1))), ok: r.ok, asked: r.questions.map((q) => q.why), byRecord: r.merged, got: facts(r.model), change: +(facts(r.model).vol - facts(open(B)).vol).toFixed(6), want })); }
if (arg !== 'wall') { const n = +arg, B = load(`designs/D008/site/m${n}.json`); const at = (i) => [(i % 40) * 2 + 0.5, Math.floor(i / 40) * 2 + 0.5]; const top = (m, i) => pick(m, [...at(i), 50], [0, 0, -1]);
  await run('two solids, one pushed by each', B, (m) => push(m, top(m, 10), 0.5), (m) => push(m, top(m, n - 1), 0.5), 1);
  await run('one solid, two faces', B, (m) => push(m, top(m, 10), 0.5), (m) => push(m, pick(m, [at(10)[0], at(10)[1], -50], [0, 0, 1]), 0.5), 1);
  await run('one face by both', B, (m) => push(m, top(m, 10), 0.5), (m) => push(m, top(m, 10), 0.25), 0.25);
} else for (const n of [24, 249]) { const B = load(`review/COLLAB/e6-wall-${n}.json`); const recess = async (m, x) => { const r = await rect(m, [[x, 0, 0.05], [x + 0.1, 0, 0.05], [x + 0.1, 0, 0.3], [x, 0, 0.3]]); await push(m, r.created.faces[0], -0.05); }; const q = K.query(open(B)); const p = B.mesh.vertices.map((v) => v.position); const X = Math.max(...p.map((v) => v[0])), Y = Math.max(...p.map((v) => v[1]));
  await run('one wall: end pushed by one, a recess in the front by the other', B, (m) => recess(m, 0.05), (m) => push(m, pick(m, [X + 50, Y / 2, 0.02], [-1, 0, 0]), 0.5), null); }
