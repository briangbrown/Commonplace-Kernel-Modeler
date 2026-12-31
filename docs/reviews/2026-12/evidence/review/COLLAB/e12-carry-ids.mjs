// E12: after `reconcile` reruns a colleague's edits, the faces they made have NEW ids in the merged model
// (the merger's). The app keeps data by face id (colors, app.js:103). Can it be carried over using only what
// the public API returns? Uses the files E5b wrote (mine = ana's window, yours = bob's round recess).
// Also: how long a canonical hash of a 1000-face save takes (for a divergence check).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { K, load } from './lib.mjs';
await load('ana');
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const base = read('./e5b-base.json'), mine = read('./e5b-ana.json'), yours = read('./e5b-bob.json');

const res = await K.reconcile(base, mine, yours);
const merged = K.saveModel(res.model);
console.log('reconcile ok:', res.ok, '| renamed returned by the API:', JSON.stringify(res.renamed));

// ids are "<tag>_<length letter><base-36 counter>" (EntityId.ts); parse without kernel internals
const parts = (id) => { const cut = id.lastIndexOf('_'); return { tag: id.slice(0, cut), n: parseInt(id.slice(cut + 2), 36) }; };
const make = (tag, n) => { const d = n.toString(36); return `${tag}_${String.fromCharCode(96 + d.length)}${d}`; };

// map: yours' id -> merged id, by the offset between each edit's firstId on the two sides
const yEdits = yours.since.edits, ran = res.ran;
const map = new Map();
const baseIds = new Set(['vertices', 'halfEdges', 'faces'].flatMap((k) => base.mesh[k].map((r) => r.id)));
const yourNew = ['vertices', 'halfEdges', 'faces'].flatMap((k) => yours.mesh[k].map((r) => r.id)).filter((id) => !baseIds.has(id));
for (const id of yourNew) {
    const p = parts(id);
    let k = -1;
    for (let i = 0; i < yEdits.length; i++) if (yEdits[i].firstId && parts(yEdits[i].firstId).tag === p.tag && parts(yEdits[i].firstId).n <= p.n) k = i;
    if (k < 0 || !ran[k].firstId) continue;
    const from = parts(yEdits[k].firstId), to = parts(ran[k].firstId);
    map.set(id, make(to.tag, to.n + (p.n - from.n)));
}
console.log('yours\' new ids:', yourNew.length, '| mapped:', map.size, '| e.g.', [...map].slice(0, 3).map(([a, b]) => `${a}->${b}`).join(' '));

// check the mapping against geometry: a mapped face must be a face of the merged model with the same corners
const ym = K.loadModel(yours, { tolerances: 'keep' }).model, yq = K.query(ym), mq = K.query(res.model);
const sig = (q, f) => { const r = q.face(f); return JSON.stringify([r.flat, r.area == null ? null : +r.area.toFixed(9), r.outline.map((v) => q.position(v).map((x) => +x.toFixed(9)).join(',')).sort()]); };
let ok = 0, bad = 0;
for (const f of yours.mesh.faces.map((r) => r.id).filter((id) => !baseIds.has(id))) {
    const to = map.get(f);
    if (to && mq.kindOf(to) === 'face' && sig(yq, f) === sig(mq, to)) ok++; else bad++;
}
console.log('new faces of yours whose mapped id is the same face in the merge:', ok, '| not:', bad);

// canonical hash of a big save (drop version/since/operationId, carriers in id order)
const big = read('./e6-wall-249.json');
const t0 = performance.now();
const { version, since, merged: mg, ...rest } = big;
for (const k of ['carriers', 'carrierOfFace', 'carrierOfHalfEdge']) rest.mesh[k]?.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const h = createHash('sha256').update(JSON.stringify(rest, (k, v) => (k === 'operationId' ? undefined : v))).digest('hex').slice(0, 16);
console.log('canonical hash of the 1000-face wall save:', h, '| ms', +(performance.now() - t0).toFixed(1), '(excludes saveModel itself)');
