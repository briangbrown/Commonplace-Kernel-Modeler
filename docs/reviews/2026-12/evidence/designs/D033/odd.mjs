// node odd.mjs: the one round of `three.mjs 60 11 5` whose shared state did not equal the edits in sequence. Where does the difference arise?
import { K, open, save, stored, baseModel, seeded, choose, measure, same, bodies } from './edits.mjs';
import { mergeDefinition } from '../D032/define.mjs';
const rnd = seeded(11), people = 5, B0 = await baseModel();
const box3 = (q, fs) => { const P = [...new Set(fs.flatMap((f) => [...q.face(f).outline]))].map((v) => q.position(v)); return [0, 1, 2].map((i) => [Math.min(...P.map((p) => p[i])).toFixed(3), Math.max(...P.map((p) => p[i])).toFixed(3)].join('..')).join('  '); };
for (let i = 0; i < 60; i++) {
  const e = Array.from({ length: people }, () => choose(B0, rnd)); if (e.some((x) => !x)) continue;
  let docs; try { docs = []; for (const x of e) { const m = open(B0); await x.run(m); docs.push(stored(save(m))); } } catch { continue; }
  let head = docs[0], ok = true; for (let k = 1; k < people; k++) { const r = await mergeDefinition(B0, docs[k], head, () => 'theirs', 'checks'); if (!r.ok || r.questions.length) { ok = false; break; } head = stored(save(r.model)); } if (!ok) continue;
  const seq = open(B0); for (const x of e) await x.run(seq); const got = open(head); if (same(measure(got), measure(seq))) continue;
  console.log('trial', i, e.map((x) => x.kind).join(' | '), '\nshared  ', JSON.stringify(measure(got)), '\nsequence', JSON.stringify(measure(seq)));
  for (const [n, m] of [['shared', got], ['sequence', seq]]) { const q = K.query(m); console.log(n); for (const b of bodies(m)) console.log('   ', b.length, 'faces ', box3(q, b)); }
  // which pair of edits, alone, already differs?
  for (let a = 0; a < people; a++) for (let b = a + 1; b < people; b++) { const r = await mergeDefinition(B0, docs[b], docs[a], () => 'theirs', 'checks'); const s = open(B0); await e[a].run(s); await e[b].run(s); if (r.ok && !same(measure(r.model), measure(s))) console.log('pair', a, b, e[a].kind, e[b].kind, 'merged', JSON.stringify(measure(r.model)), 'sequence', JSON.stringify(measure(s)), 'questions', r.questions.length); }
  break;
}
