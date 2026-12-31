// node three.mjs <trials> <seed> [people] [solids]: people edit one definition at the same moment, one edit each from the same state.
// A relay takes them in order. Each later one merges with what was accepted before it (D032's rule) and sends the result.
// A question is answered "theirs" for now: that person's change is held, and the others' stay.
import { open, save, stored, baseModel, seeded, choose, measure, same, tallier } from './edits.mjs';
import { mergeDefinition } from '../D032/define.mjs';
const N = +(process.argv[2] ?? 90), rnd = seeded(+(process.argv[3] ?? 3)), people = +(process.argv[4] ?? 3), solids = +(process.argv[5] ?? 0) || undefined;
const B0 = await baseModel(), T = tallier(), ms = [];
for (let i = 0; i < N; i++) {
  const e = Array.from({ length: people }, () => choose(B0, rnd, solids)); if (e.some((x) => !x)) { T.note('- not drawn'); continue; }
  const names = e.map((x) => x.kind).join(' | '); let docs; try { docs = []; for (const x of e) { const m = open(B0); await x.run(m); docs.push(stored(save(m))); } } catch { T.note('- an edit refused'); continue; }
  let head = docs[0], held = [], failed = null, met = 0;
  for (let k = 1; k < people; k++) {
    const t = performance.now(); let r; try { r = await mergeDefinition(B0, docs[k], head, () => 'theirs', 'checks'); } catch (x) { failed = 'threw ' + x.message.slice(0, 60); break; } ms.push(performance.now() - t);
    if (!r.ok) { held.push(k); T.note('  (one merge: the kernel would not join the solids; the whole change is held)', names); continue; }
    if (r.questions.length) held.push(k); met += r.merged; head = stored(save(r.model));
  }
  if (failed) { T.note(failed, names); continue; }
  const got = measure(open(head)); const inOrder = async (skip) => { try { const m = open(B0); for (let k = 0; k < people; k++) if (!skip.includes(k)) await e[k].run(m); return measure(m); } catch { return null; } };
  const want = await inOrder(held);
  T.note(`${held.length ? held.length + ' held' : 'nobody asked'}${met ? ', solids changed by several merged' : ''}: ${got.problems ? 'PROBLEMS' : !want ? 'no sequence to compare' : same(got, want) ? 'the shared state equals the accepted edits in sequence' : 'NOT EQUAL'}`, want && !same(got, want) ? `${names} held ${held} got ${got.vol}/${got.area} want ${want.vol}/${want.area}` : null);
}
T.print(); ms.sort((p, q) => p - q); console.log('ms per merge: median', ms[ms.length >> 1]?.toFixed(0), 'max', ms.at(-1)?.toFixed(0));
