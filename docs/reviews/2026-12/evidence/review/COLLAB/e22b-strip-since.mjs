// E22b: the kernel's edit record names the oldest save in a chain, not the last one (E3). Does removing `since`
// from a save before loading it start a new record at that save, so that it can serve as a merge base?
import { K, load, newModel, must, summary } from './lib.mjs';
await load('ana');
const save = (m) => JSON.parse(JSON.stringify(K.saveModel(m)));
const open = (d) => K.loadModel(JSON.parse(JSON.stringify(d)), { tolerances: 'keep' }).model;
const strip = (d) => { const { since, merged, ...rest } = d; return rest; };
const m0 = newModel();
let r = must(await K.draw.rectangle(m0, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m0, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const d0 = save(m0);
const ana = open(d0);
r = must(await K.draw.rectangle(ana, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'window');
must(await K.offset(ana, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 }), 'window push');
const d1 = save(ana), d1s = strip(d1);
console.log('d1.since.version === d0.version', d1.since.version === d0.version, '| d1 edits', d1.since.edits.length);
const bob = open(d1s);
r = must(await K.draw.circle(bob, { center: [4, 1.5, 1.25], radius: 0.4, normal: [1, 0, 0], hostFaceId: K.query(bob).pickFace([5, 1.5, 0.2], [-1, 0, 0])?.faceId }), 'circle');
must(await K.offset(bob, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.1 }), 'recess');
const d2 = save(bob);
console.log('loaded without since: d2.since.version === d1.version', d2.since.version === d1.version, '| d2 edits', d2.since.edits.map((e) => e.verb).join(', '));
const u = await K.reconcile(d1s, d0, d2);
console.log('take the window out from under the recess, edit record whole: ok', u.ok, '| ran', u.ran.length, '| conflicts', u.conflicts.length, u.ok ? '| ' + JSON.stringify(summary(u.model)) : '');
// and the ordinary rebase: Ana kept working on d1 (a second window) while Bob made the recess
const ana2 = open(d1s);
r = must(await K.draw.rectangle(ana2, { corners: [[2.5, 0, 1], [3.5, 0, 1], [3.5, 0, 2], [2.5, 0, 2]] }), 'window 2');
must(await K.offset(ana2, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 }), 'window 2 push');
const d2a = save(ana2);
const v = await K.reconcile(d1s, d2, d2a);     // Bob's save is the accepted head; Ana's edits are run again on it
console.log('rebase Ana onto Bob: ok', v.ok, '| ran', v.ran.map((e) => e.verb).join(', '), v.ok ? '| ' + JSON.stringify(summary(v.model)) : '');
const out = save(v.model);
console.log('the rebased save: since.version === Bob\'s version', out.since?.version === d2.version, '| merged', JSON.stringify({ ...out.merged, ran: out.merged?.ran?.length }));
