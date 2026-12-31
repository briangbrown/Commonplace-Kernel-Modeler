// Solids that touch: does drawing keep them apart, and does taking one of them from the other side join them?
import { K, newModel, save, open, stored, box, pick, push, facts, idsOf } from './lib.mjs';
import { bodies, exchange } from './lib-exchange.mjs';
const top = (m, x, y) => pick(m, [x, y, 50], [0, 0, -1]);
const m = newModel(); await box(m, 0, 0, 0, 4, 3, 2.5); await box(m, 4, 0, 0, 4, 3, 2.5); console.log('two boxes drawn side by side:', bodies(m).length, 'bodies', JSON.stringify(facts(m)));
const a = newModel(); await box(a, 0, 0, 0, 4, 3, 2.5); await box(a, 6, 0, 0, 4, 3, 2.5); const B = stored(save(a)); console.log('two boxes apart:', bodies(open(B)).length, 'bodies');
const mine = open(B); await push(mine, top(mine, 1, 1), 1); const theirs = open(B); await push(theirs, pick(theirs, [5, 1.5, 1], [1, 0, 0]), 2); const dy = stored(save(theirs)), dm = stored(save(mine)); console.log('theirs pushed the second box until it touches the first:', bodies(theirs).length, 'bodies', JSON.stringify(facts(theirs)));
const f = new Set(bodies(open(B)).find((b) => b.includes(top(open(B), 7, 1)))); const r = await exchange(dm, dy, (b) => b.some((x) => f.has(x))); console.log('taken from theirs:', r.ok ? bodies(r.model).length + ' bodies ' + JSON.stringify(facts(r.model)) : r.code);
const c = await K.reconcile(B, dm, dy); console.log('record merge:', c.ok ? bodies(c.model).length + ' bodies ' + JSON.stringify(facts(c.model)) : c.conflicts.map((x) => x.kind).join());
