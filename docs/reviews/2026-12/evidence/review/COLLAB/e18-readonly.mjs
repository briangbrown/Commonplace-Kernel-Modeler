// E18: can the kernel itself refuse edits to a model the user does not hold (a lock, a view-only share)?
// MeshHistory takes an `editGuard`; the general refusal codes include `read-only-context`.
import { K, load, canon } from './lib.mjs';
await load('ana');
let locked = false;
const history = new K.MeshHistory({ maxStackSize: 400, editGuard: { check: () => locked } });
const m = new K.Model({ history });
const rect = (x) => K.draw.rectangle(m, { corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] });
let r = await rect(0); console.log('unlocked: ok', r.ok, '| faces', K.query(m).counts().faceCount);
locked = true;
const before = canon(K.saveModel(m));
r = await rect(2); console.log('locked:   ok', r.ok, '| code', r.error?.code, '| kind', r.error?.kind, '| message:', r.error?.message, '| model unchanged', canon(K.saveModel(m)) === before);
r = await K.offset(m, { mode: 'push', faceIds: K.query(m).faceIds(), distance: 1 }, { dryRun: true }); console.log('locked, dry run: ok', r.ok, '| code', r.error?.code);
console.log('locked: undo still runs?', K.undo(m), '| faces', K.query(m).counts().faceCount, '(undo is not guarded)');
