// node undo.mjs <trials> <seed> <later edits>: Ana makes one edit; Bob then makes 1 or 2 on what he sees. Ana's edit is taken out by D032's rule:
//   base = after Ana's step, one side = before it, the other = the newest state. A question means the undo is refused.
// The wanted result is Bob's edits alone on the state before Ana's step, where they can be made there.
import { open, save, stored, baseModel, seeded, choose, measure, same, tallier } from './edits.mjs';
import { mergeDefinition } from '../D032/define.mjs';
const N = +(process.argv[2] ?? 90), rnd = seeded(+(process.argv[3] ?? 3)), later = +(process.argv[4] ?? 1), solids = +(process.argv[5] ?? 0) || undefined;
const B0 = await baseModel(), T = tallier(), ms = [];
for (let i = 0; i < N; i++) {
  const a = choose(B0, rnd, solids); if (!a) { T.note('- not drawn'); continue; }
  let m; try { m = open(B0); await a.run(m); } catch { T.note('- Ana refused'); continue; }
  const B1 = stored(save(m)); const bobs = []; let ok = true;
  for (let k = 0; k < later; k++) { const b = choose(stored(save(m)), rnd, solids); if (!b) { ok = false; break; } try { await b.run(m); } catch { ok = false; break; } bobs.push(b); }
  if (!ok) { T.note('- Bob not drawn or refused'); continue; }
  const B2 = stored(save(m)), names = `${a.kind} | ${bobs.map((b) => b.kind).join('+')}`;
  // Bob alone
  let alone = null; try { const x = open(B0); for (const b of bobs) await b.run(x); alone = measure(x); const y = measure(open(B2)); if (alone.open !== y.open || alone.problems) alone = null; } catch { alone = null; }
  const t = performance.now(); let r; try { r = await mergeDefinition(B1, B0, B2, () => 'theirs', 'checks'); } catch (x) { T.note('threw ' + x.message.slice(0, 80), names); continue; } ms.push(performance.now() - t);
  const touch = same(measure(open(B1)), measure(open(B0))) ? '' : '';
  if (r.questions.length) { T.note(`refused (a question: ${[...new Set(r.questions.map((x) => x.why.split(':')[0]))].join(', ')})${alone ? '' : ', and Bob\'s edit cannot stand alone'}`, names); continue; }
  if (!r.ok) { T.note(`refused (the kernel would not join the solids: ${r.code})`, names); continue; }
  const x = measure(r.model); const how = r.merged ? 'one solid changed by both, merged' : 'solids apart';
  if (x.problems) T.note(`taken out, ${how}: PROBLEMS`, names);
  else if (!alone) T.note(`taken out, ${how}: Bob's edit cannot be made alone, so nothing to compare`, `${names} vol ${x.vol} open ${x.open}`);
  else T.note(`taken out, ${how}: ${same(x, alone) ? 'equal to Bob\'s edits alone' : 'NOT EQUAL'}`, same(x, alone) ? null : `${names} got ${x.vol}/${x.area} want ${alone.vol}/${alone.area}`);
}
T.print(); ms.sort((p, q) => p - q); console.log('ms per undo: median', ms[ms.length >> 1]?.toFixed(0), 'max', ms.at(-1)?.toFixed(0));
