// Can solids be combined from state alone? merged = (mine - (base - theirs)) + (theirs - base)
import { K, newModel, must, save, open, stored, box, pick, push, windowFront, facts } from './lib.mjs';
const base0 = newModel(); await box(base0, 0, 0, 0, 4, 3, 2.5); const B = save(base0);
const top = (m) => pick(m, [2, 1.5, 50], [0, 0, -1]);
const S = {
  'two windows apart (29.6)': [(m) => windowFront(m, 0.3), (m) => windowFront(m, 2.5)],
  'two windows overlapping (29.7)': [(m) => windowFront(m, 1), (m) => windowFront(m, 1.5)],
  'same face +1, +0.5': [(m) => push(m, top(m), 1), (m) => push(m, top(m), 0.5)],
  'top pushed, side pushed': [(m) => push(m, top(m), 1), (m) => push(m, pick(m, [50, 1.5, 1], [-1, 0, 0]), 1)],
};
const step = async (verb, a, other) => { const r = await K[verb](a, { other }, { exactOnly: true }).catch((e) => ({ ok: false, error: { code: 'threw ' + e.message.slice(0, 80) } })); return r; };
for (const [name, [f, g]] of Object.entries(S)) {
  const mine = open(B); await f(mine); const theirs = open(B); await g(theirs);
  const removed = open(B); const r1 = await step('subtract', removed, theirs);
  const added = open(save(theirs)); const r2 = await step('subtract', added, open(B));
  console.log(`## ${name}\n   removed by theirs: ${r1.ok ? JSON.stringify(facts(removed)) : r1.error.code} | added by theirs: ${r2.ok ? JSON.stringify(facts(added)) : r2.error.code}`);
  const out = open(save(mine)); let log = [];
  if (r1.ok && facts(removed).faces) { const r = await step('subtract', out, removed); log.push(r.ok ? 'ok' : r.error.code); }
  if (r2.ok && facts(added).faces) { const r = await step('unite', out, added); log.push(r.ok ? 'ok' : r.error.code); }
  console.log(`   combined: ${log.join(', ')} -> ${JSON.stringify(facts(out))}`);
}
