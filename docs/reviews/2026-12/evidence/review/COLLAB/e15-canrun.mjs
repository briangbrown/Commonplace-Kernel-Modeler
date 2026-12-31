// E15: `canRun` as a cheap check that a queued operation still resolves after someone else's edit.
import { readFileSync } from 'node:fs';
import { K, load } from './lib.mjs';
await load('ana');
const m = K.loadModel(JSON.parse(readFileSync(new URL('./e6-wall-249.json', import.meta.url), 'utf8')), { tolerances: 'keep' }).model, q = K.query(m);
const face = q.pickFace([0.175, -5, 0.175], [0, 1, 0]).faceId;
const show = async (label, fn) => { try { const r = fn(); console.log(label, r && typeof r.then === 'function' ? '(async)' : '(sync)', JSON.stringify(await r)); } catch (e) { console.log(label, 'THREW', e.constructor.name, e.message); } };
await show('canRun push, face present :', () => K.canRun(m, 'offset', { mode: 'push', faceIds: [face], distance: 0.1 }));
await show('canRun push, face gone    :', () => K.canRun(m, 'offset', { mode: 'push', faceIds: ['bob_a7'], distance: 0.1 }));
await show('canRun erase, id gone     :', () => K.canRun(m, 'erase', { entityIds: ['bob_a7'] }));
await show('canRun bad operands       :', () => K.canRun(m, 'offset', { mode: 'push', faceIds: 7 }));
await show('canRun unknown verb name  :', () => K.canRun(m, 'explode', {}));
const t = performance.now(); for (let i = 0; i < 200; i++) await K.canRun(m, 'offset', { mode: 'push', faceIds: [face], distance: 0.1 });
console.log('canRun on the 1000-face wall: ms per call', ((performance.now() - t) / 200).toFixed(3));
console.log('REFUSAL_KINDS:', JSON.stringify(K.REFUSAL_KINDS), '| refusal codes of offset:', K.refusalCodes('offset').length);
