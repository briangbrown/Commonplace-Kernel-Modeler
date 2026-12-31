// E22: can one person's edit be taken out from under a later edit by someone else (per-user undo in a shared
// definition) with the kernel's public three-way merge?  undo(k) = reconcile(base = state after k,
// mine = state before k, yours = state now): the later edits are run again on the state without k.
import { K, load, newModel, must, summary } from './lib.mjs';
await load('ana');
const save = (m) => JSON.parse(JSON.stringify(K.saveModel(m)));
const open = (d) => K.loadModel(JSON.parse(JSON.stringify(d)), { tolerances: 'keep' }).model;
const m0 = newModel();
let r = must(await K.draw.rectangle(m0, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m0, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const d0 = save(m0);                                            // the box
const ana = open(d0);
r = must(await K.draw.rectangle(ana, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'window');
const windowFace = r.created.faces[0];
must(await K.offset(ana, { mode: 'push', faceIds: [windowFace], distance: -0.2 }), 'window push');
const d1 = save(ana);                                           // + Ana's window
console.log('box', summary(m0).volume, '| + window', summary(ana).volume);

// case 1: Bob's later edit is elsewhere (a round recess in another wall)
const bob = open(d1);
r = must(await K.draw.circle(bob, { center: [4, 1.5, 1.25], radius: 0.4, normal: [1, 0, 0], hostFaceId: K.query(bob).pickFace([5, 1.5, 0.2], [-1, 0, 0])?.faceId }), 'circle');
must(await K.offset(bob, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.1 }), 'recess');
const d2 = save(bob);
console.log('+ recess', summary(bob).volume, '| edits recorded since the window:', d2.since.edits.map((e) => e.verb).join(', '));
let t = performance.now();
let u = await K.reconcile(d1, d0, d2);
console.log('case 1, take the window out from under the recess: ok', u.ok, '| ran', u.ran.length, '| conflicts', u.conflicts.length, '| ms', +(performance.now() - t).toFixed(0), u.ok ? '| ' + JSON.stringify(summary(u.model)) : '');

// case 2: Bob's later edit builds on Ana's window (he pushes the back of her recess 0.1 deeper)
const bob2 = open(d1);
const back = K.query(bob2).pickFace([1.5, -1, 1.5], [0, 1, 0])?.faceId;
must(await K.offset(bob2, { mode: 'push', faceIds: [back], distance: -0.1 }), 'deeper');
const d2b = save(bob2);
console.log('window made deeper by Bob:', summary(bob2).volume);
u = await K.reconcile(d1, d0, d2b);
console.log('case 2, take the window out from under an edit that builds on it: ok', u.ok, '| ran', u.ran.length, '| conflicts', u.conflicts.map((c) => c.kind).join(','), '| regions', u.regions.length);
