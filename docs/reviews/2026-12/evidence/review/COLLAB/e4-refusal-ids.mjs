// E4: what a refused verb, a dry run, a preview plan, a clone and an undo do to the model and to the
// process-wide id counter. The counter is read through the kernel's internal EntityId module (for
// measurement only; the app must not depend on it).
import { K, KROOT, load, newModel, must, canon, summary } from './lib.mjs';
const EID = await import(`${KROOT}/core/half-edge/EntityId.js`);
await load('ana');
const mark = () => EID.entityIdMark();
const snap = (m) => canon(K.saveModel(m), { dropLineage: false });

const m = newModel(), q = K.query(m);
let r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const top = q.pickFace([2, 1.5, 10], [0, 0, -1]).faceId;
console.log('box:', summary(m), '| counter', mark());

const probe = async (label, fn) => {
    const before = snap(m), c0 = mark();
    let res; try { res = await fn(); } catch (e) { res = { threw: e.message }; }
    const same = snap(m) === before;
    console.log(`${label}: ok=${res?.ok} code=${res?.error?.code ?? '-'} kind=${res?.error?.kind ?? '-'} | model unchanged=${same} | ids drawn=${mark() - c0}`, res?.threw ? `THREW ${res.threw}` : '', res?.error?.stops ? `stops=${JSON.stringify(res.error.stops)}` : '');
    return res;
};

console.log('\n-- refusals --');
await probe('erase unknown id        ', () => K.erase(m, { entityIds: ['nope'] }));
await probe('push top down past floor', () => K.offset(m, { mode: 'push', faceIds: [top], distance: -5 }));
await probe('push with zero distance ', () => K.offset(m, { mode: 'push', faceIds: [top], distance: 0 }));
await probe('bad operands            ', () => K.offset(m, { mode: 'push', faceIds: 'x', distance: 1 }));
await probe('circle radius 0         ', () => K.draw.circle(m, { center: [1, 1, 2.5], radius: 0, normal: [0, 0, 1] }));
const far = newModel();
must(await K.draw.cuboid(far, { base: { kind: 'rectangle', corners: [[10, 10, 0], [11, 10, 0], [11, 11, 0], [10, 11, 0]] }, height: 1 }), 'cuboid');
await probe('intersect with a solid that does not overlap', () => K.intersect(m, { other: far }));
await probe('sweep along edges that bound faces', () => K.sweep(m, { profileFaceId: top, pathEdgeIds: q.face(top).edgeIds.slice(0, 1) }));

console.log('\n-- things that are not commits --');
await probe('dry run of a push       ', () => K.offset(m, { mode: 'push', faceIds: [top], distance: 1 }, { dryRun: true }));
await probe('canRun                  ', async () => K.canRun(m, 'offset', { mode: 'push', faceIds: [top] }));
await probe('planTransform (preview) ', async () => { const p = K.planTransform(m, { entityIds: [top], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }, { bend: 'fold' }); return { ok: !!p?.ok || !!p?.preview, error: p?.error }; });
await probe('clone                   ', async () => { m.clone(); return { ok: true }; });
await probe('clone + erase one face (the app\'s isolate)', async () => { const c = m.clone(); return K.erase(c, { entityIds: [top] }); });
await probe('save + load             ', async () => K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }));
await probe('tessellate              ', async () => { K.tessellate(m).frame({ curvature: false, faceDebug: false }); return { ok: true }; });

console.log('\n-- commit, undo, redo, commit --');
const c0 = mark();
r = must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line');
console.log('line drew', mark() - c0, 'ids; created faces', r.created.faces, 'halfEdges', r.created.halfEdges.length);
const after = snap(m), idsAfter = JSON.stringify(q.faceIds());
const cLine = mark();
K.undo(m);
console.log('counter before the line', c0, '| after the line', cLine, '| after undo', mark(), '(undo does not move it back)');
K.redo(m);
console.log('after redo: same save as before the undo?', snap(m) === after, '| same face ids?', JSON.stringify(q.faceIds()) === idsAfter);
K.undo(m);
const c1 = mark();
const r2 = must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line again');
console.log('same line drawn again after an undo: same ids as the first time?', JSON.stringify(r2.created) === JSON.stringify(r.created), '| drew', mark() - c1, 'ids from counter', c1);
