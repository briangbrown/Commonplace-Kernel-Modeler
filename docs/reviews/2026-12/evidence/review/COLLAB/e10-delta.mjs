// E10: a third way to ship an edit: neither the operation nor the whole snapshot, but the records of the save
// that the edit added, changed or removed (by id). How big is that for typical edits at 100 and 1000 faces?
// node e10-delta.mjs <wall|boxes> <n>
import { readFileSync } from 'node:fs';
import { K, load, must, gz, summary } from './lib.mjs';
const [kind, n] = process.argv.slice(2);
await load('ana');
const text = readFileSync(new URL(`./e6-${kind}-${n}.json`, import.meta.url), 'utf8');
const m = K.loadModel(JSON.parse(text), { tolerances: 'keep' }).model, q = K.query(m);
const TABLES = ['vertices', 'halfEdges', 'faces', 'carriers', 'carrierOfFace', 'carrierOfHalfEdge'];
const strip = (r) => JSON.stringify(r, (k, v) => (k === 'operationId' ? undefined : v));
const index = (doc) => { const out = {}; for (const t of TABLES) { out[t] = new Map(); for (const r of doc.mesh[t] || []) out[t].set(r.id, strip(r)); } return out; };
function delta(a, b) {
    const d = { put: {}, del: {} }; let records = 0;
    for (const t of TABLES) {
        const put = [], del = [];
        for (const [id, s] of b[t]) if (a[t].get(id) !== s) put.push(JSON.parse(s));
        for (const id of a[t].keys()) if (!b[t].has(id)) del.push(id);
        if (put.length) d.put[t] = put; if (del.length) d.del[t] = del;
        records += put.length + del.length;
    }
    const s = JSON.stringify(d);
    return { records, bytes: s.length, gzip: gz(s) };
}
const P = kind === 'wall'
    ? { rect: [[0.05, 0, 0.05], [0.3, 0, 0.05], [0.3, 0, 0.3], [0.05, 0, 0.3]], depth: -0.1, pick: [[0.175, -5, 0.175], [0, 1, 0]] }
    : { rect: [[0.2, 0.2, 1], [0.8, 0.2, 1], [0.8, 0.8, 1], [0.2, 0.8, 1]], depth: -0.2, pick: [[0.5, 0.5, 5], [0, 0, -1]] };
const face = q.pickFace(...P.pick).faceId;
const rows = [];
async function step(name, op, fn, undo = true) {
    const before = index(K.saveModel(m));
    must(await fn(), name);
    const d = delta(before, index(K.saveModel(m)));
    rows.push({ edit: name, opBytes: JSON.stringify(op).length, deltaRecords: d.records, deltaBytes: d.bytes, deltaGzip: d.gzip });
    if (undo) K.undo(m);
}
const total = Object.values(index(K.saveModel(m))).reduce((s, t) => s + t.size, 0);
let op = { verb: 'draw.rectangle', params: { corners: P.rect } };
let r;
await step('draw.rectangle on a face', op, async () => (r = await K.draw.rectangle(m, op.params)), false);
op = { verb: 'offset', params: { mode: 'push', faceIds: [r.created.faces[0]], distance: P.depth } };
await step('offset push (recess)', op, () => K.offset(m, op.params));
K.undo(m);
op = { verb: 'offset', params: { mode: 'push', faceIds: [face], distance: 0.1 } };
await step('offset push of a whole face', op, () => K.offset(m, op.params));
op = { verb: 'erase', params: { entityIds: [face] } };
await step('erase a face', op, () => K.erase(m, op.params));
op = { verb: 'move', params: { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1] } } };
await step('move (rigid, whole model)', op, () => K.move(m, op.params));
console.log(`${kind}-${n}: ${summary(m).faces} faces, ${total} records, snapshot ${text.length} bytes (${gz(text)} gzip)`);
console.table(rows);
