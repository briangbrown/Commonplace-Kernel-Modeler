// One transaction that holds many kernel steps on one model.
// trimHistory (app.js:199-208) drops the oldest undo entries while any model has more than 48
// kernel steps in the undo list. What if a single transaction holds more than 48 by itself?
// The one built-in operation whose kernel-step count grows with the model is ops.push with
// "workaround 1" (app.js:416-431): one erase per filled hole of the pushed face, then the push.
//   node probe-big-tx.mjs [holes]        (default 48 filled holes -> 49 kernel steps)
import fs from 'node:fs';
import { open } from './browser.mjs';
const HOLES = Number(process.argv[2] || 48);
const { page, close, errors } = await open({ query: '?empty' });
const out = await page.evaluate(async (HOLES) => {
    const { ops, THREE, doc, history } = plumbline;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const out = { holes: HOLES };
    const cols = Math.ceil(Math.sqrt(HOLES)), size = cols * 2 + 1;
    const slab = await ops.rectangle([V(0, 0, 0), V(size, 0, 0), V(size, size, 0), V(0, size, 0)]);
    let t0 = performance.now();
    for (let i = 0; i < HOLES; i++) {                       // column footprints drawn on the slab outline
        const x = 1 + 2 * (i % cols), y = 1 + 2 * Math.floor(i / cols);
        await ops.rectangle([V(x, y, 0), V(x + 1, y, 0), V(x + 1, y + 1, 0), V(x, y + 1, 0)]);
    }
    out.drawMs = Math.round(performance.now() - t0);
    const q = doc.root.q;
    const ring = q.faceIds().find((f) => q.face(f).holes.length === HOLES);
    out.before = { faces: q.counts().faceCount, ringHoles: ring ? q.face(ring).holes.length : null, undo: history.undo.length, groups: doc.insts.length };
    t0 = performance.now();
    const r = await ops.push(ring, 0.3);
    out.pushMs = Math.round(performance.now() - t0);
    out.push = { resolved: r === null ? null : Object.keys(r), status: document.querySelector('#status').textContent };
    const last = history.undo.at(-1);
    out.after = { undo: history.undo.length, redo: history.redo.length, groups: doc.insts.length,
        newestLabel: last ? last.label : null, kernelStepsOnRootInNewest: last ? last.steps.filter((s) => s.model === doc.root.model).length : null,
        bodies: doc.root.q.bodies().map((b) => b.closed), faces: doc.root.q.counts().faceCount };
    const undone = await plumbline.undo();
    out.undo = { returned: undone, status: document.querySelector('#status').textContent, groups: doc.insts.length, faces: doc.root.q.counts().faceCount,
        undoButtonDisabled: document.querySelector('#btn-undo').disabled };
    return out;
}, HOLES);
out.errors = errors;
await close();
fs.writeFileSync(new URL(`./probe-big-tx.${HOLES}.out.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
