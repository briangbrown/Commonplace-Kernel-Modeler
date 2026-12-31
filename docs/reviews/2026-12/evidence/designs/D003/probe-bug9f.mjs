// BUG-9: close the base after the push, then push the other half. Clean sequence, nothing else in between.
import { K, P, rect, summary, FT } from './k.mjs';
await K.loadKernel();
const res = (r) => ({ ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), made: r.created?.faces?.length });
const m = new K.Model(), q = K.query(m);
await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) });
await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] });
const left = q.faceIds().find((f) => q.face(f).outline.every((v) => q.position(v)[0] <= 5 * FT + 1e-9));
const right = q.faceIds().find((f) => f !== left);
console.log('push left half 3ft', JSON.stringify(res(await K.offset(m, { mode: 'push', faceIds: [left], distance: 3 * FT }))), JSON.stringify(summary(m)));
console.log('close the base with a closed line', JSON.stringify(res(await K.draw.line(m, { points: rect(0, 0, 5, 10), closed: true }))), JSON.stringify(summary(m)));
console.log('push right half 5ft', JSON.stringify(res(await K.offset(m, { mode: 'push', faceIds: [right], distance: 5 * FT }))), JSON.stringify(summary(m)));
