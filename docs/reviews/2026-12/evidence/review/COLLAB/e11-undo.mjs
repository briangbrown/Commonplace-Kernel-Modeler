// E11: what the app's undo does when a second person's edit has landed on the same model.
// The app's transaction keeps, for a kernel step, only the model (app.js:157 `this.steps.push({ model })`)
// and undoes it with `K.undo(model)` (app.js:189), which takes back that model's NEWEST step, whoever made it.
import { K, load, newModel, must, summary } from './lib.mjs';
await load('ana');

class Tx { // the same record and the same rewind as app.js:149-196, kernel steps only
    constructor(label) { this.label = label; this.steps = []; }
    async k(model, run) { const r = await run(model); if (!r.ok) throw new Error(r.error.message); this.steps.push({ model }); return r; }
    undo() { for (let i = this.steps.length - 1; i >= 0; i--) K.undo(this.steps[i].model); }
}
const m = newModel(), q = K.query(m);
let r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const vol = () => summary(m).volume;
console.log('box                               volume', vol());

// Ana's action: a window (30 - 0.2 = 29.8)
const ana = new Tx('Ana: window');
r = await ana.k(m, (x) => K.draw.rectangle(x, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }));
await ana.k(m, (x) => K.offset(x, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 }));
console.log('after Ana\'s window                volume', vol(), '(-0.2)');

// Bob's action arrives and is applied to the same model: a round recess (-0.0503)
const bob = new Tx('Bob: recess');
const host = q.pickFace([10, 1.5, 1], [-1, 0, 0]).faceId;
r = await bob.k(m, (x) => K.draw.circle(x, { center: [4, 1.5, 1], radius: 0.4, normal: [1, 0, 0], hostFaceId: host }));
await bob.k(m, (x) => K.offset(x, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.1 }));
console.log('after Bob\'s recess                volume', vol(), '(-0.0503)');

// Ana presses undo: her transaction undoes "its" two steps
ana.undo();
const v = vol();
console.log('after Ana undoes HER window       volume', v, Math.abs(v - 29.8) < 1e-6 ? '=> Bob\'s recess was undone, Ana\'s window is still there' : Math.abs(v - 29.949734518) < 1e-6 ? '=> Ana\'s window undone (correct)' : '=> something else');

// The kernel has no "undo that step": history is one stack per model.
console.log('kernel history API on a model: undo(model), redo(model) only; exported names with "undo":', Object.keys(K).filter((n) => /undo|redo|history/i.test(n)));
