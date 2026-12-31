// Why does pushing two different boxes of one height conflict?
import { K, newModel, must, save, open, stored, withLineage, box, pick, push, windowFront, facts } from './lib.mjs';
const top = (m, x, y) => pick(m, [x, y, 50], [0, 0, -1]);
const brief = (c) => JSON.stringify({ kind: c.kind, id: c.id, field: c.field, base: c.base, mine: c.mine, yours: c.yours }).slice(0, 420);
async function tryIt(name, build, f, g) {
  const m0 = newModel(); await build(m0); const B = save(m0);
  const mine = open(B); await f(mine); const yours = open(B); await g(yours);
  const dm = save(mine), dy = save(yours);
  const r = await K.reconcile(stored(B), stored(dm), stored(dy));
  console.log(`## ${name}: ${r.ok ? 'clean ' + JSON.stringify(facts(r.model)) : 'conflicts ' + r.conflicts.length + ', regions ' + r.regions.length}`);
  for (const c of r.conflicts.slice(0, 3)) console.log('   ' + brief(c));
  if (!r.ok) {
    const full = await K.reconcile(B, dm, dy); console.log(`   edits run again: ${full.ok ? JSON.stringify(facts(full.model)) : 'refused'}`);
    for (const side of ['mine', 'yours']) { const p = await K.reconcile(stored(B), stored(dm), stored(dy), { picks: r.regions.map((region) => ({ region, side })) }); console.log(`   pick ${side}: ${p.ok ? JSON.stringify(facts(p.model)) : 'refused ' + p.conflicts.map((c) => c.kind).join(',')}`); }
  }
  return { B, dm, dy, r };
}
await tryIt('two boxes, tops at one height', async (m) => { await box(m, 0, 0, 0, 2, 2, 2); await box(m, 5, 0, 0, 2, 2, 2); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, top(m, 6, 1), 0.5));
await tryIt('two boxes, one height, pushed to different heights', async (m) => { await box(m, 0, 0, 0, 2, 2, 2); await box(m, 5, 0, 0, 2, 2, 2); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, top(m, 6, 1), 0.7));
await tryIt('two boxes, heights 2 and 2.5', async (m) => { await box(m, 0, 0, 0, 2, 2, 2); await box(m, 5, 0, 0, 2, 2, 2.5); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, top(m, 6, 1), 0.5));
await tryIt('three boxes, one height', async (m) => { for (const x of [0, 5, 10]) await box(m, x, 0, 0, 2, 2, 2); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, top(m, 11, 1), 0.7));
await tryIt('two boxes in a row, a window in the front of each', async (m) => { await box(m, 0, 0, 0, 4, 3, 2.5); await box(m, 10, 0, 0, 4, 3, 2.5); }, (m) => windowFront(m, 1), (m) => windowFront(m, 11));
await tryIt('17 boxes', async (m) => { for (let i = 0; i < 17; i++) await box(m, i * 3, 0, 0, 2, 2, 2); }, (m) => push(m, top(m, 1, 1), 0.5), (m) => push(m, top(m, 49, 1), 0.5));
