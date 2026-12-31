// Does a saved model grow with the number of edits made since it was loaded? (kernel in Node, same package the app bundles)
// The app's autosave -> reload -> edit -> autosave cycle is exactly: loadModel(saved) ... edits ... saveModel().
import zlib from 'node:zlib';
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const mk = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
const size = (m) => { const d = K.saveModel(m); const t = JSON.stringify(d); return { chars: t.length, gzip: zlib.gzipSync(t).length, since: d.since ? JSON.stringify(d.since).length : 0, edits: d.since?.edits?.length ?? null, mesh: JSON.stringify(d.mesh).length, doc: d }; };
const top = (m) => { const q = K.query(m); return q.faceIds().find((f) => (q.face(f).normal || [])[2] > 0.9); };

// A: a fresh model (never loaded): 1 box, then 200 pushes of its top face
let m = mk();
await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 });
let s0 = size(m);
for (let i = 0; i < 200; i++) { const r = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: i % 2 ? -0.1 : 0.1 }); if (!r.ok) throw new Error(r.error.message); }
let s1 = size(m);
console.log('A fresh model, never loaded : before', s0.chars, 'after 200 pushes', s1.chars, 'since', s1.since);

// B: the same box saved and loaded (as after a page reload), then pushes
const rows = [];
let cur = K.loadModel(JSON.parse(JSON.stringify(s0.doc)), { tolerances: 'keep' }).model;
rows.push({ edits: 0, ...size(cur), doc: undefined });
let total = 0;
for (const batch of [1, 9, 40, 50, 100, 300]) {
    for (let i = 0; i < batch; i++) { const r = await K.offset(cur, { mode: 'push', faceIds: [top(cur)], distance: (total + i) % 2 ? -0.1 : 0.1 }); if (!r.ok) throw new Error(r.error.message); }
    total += batch;
    rows.push({ edits: total, ...size(cur), doc: undefined });
}
console.log('B loaded once, then edited (one session):'); console.table(rows.map(({ doc, ...r }) => r));

// C: across sessions: save -> load -> 50 edits, repeated 6 times (each load is a "reload of the page")
let doc = s0.doc; const rows2 = [];
for (let sess = 1; sess <= 6; sess++) {
    const mm = K.loadModel(JSON.parse(JSON.stringify(doc)), { tolerances: 'keep' }).model;
    for (let i = 0; i < 50; i++) { const r = await K.offset(mm, { mode: 'push', faceIds: [top(mm)], distance: i % 2 ? -0.1 : 0.1 }); if (!r.ok) throw new Error(r.error.message); }
    const s = size(mm); doc = s.doc;
    rows2.push({ session: sess, editsEver: sess * 50, chars: s.chars, gzip: s.gzip, since: s.since, editsRecorded: s.edits, mesh: s.mesh });
}
console.log('C six sessions of 50 pushes each (save, load, edit, save ...):'); console.table(rows2);
console.log('sample of since.edits[0]:', JSON.stringify(doc.since?.edits?.[0]).slice(0, 300));
console.log('since keys:', doc.since && Object.keys(doc.since), 'became keys:', doc.since && Object.keys(doc.since.became || {}), 'became sizes:', doc.since && Object.fromEntries(Object.entries(doc.since.became || {}).map(([k, v]) => [k, JSON.stringify(v).length])));
// D: does undo shrink it? and does a load of the grown file take longer?
let t = performance.now(); for (let i = 0; i < 20; i++) K.loadModel(JSON.parse(JSON.stringify(doc)), { tolerances: 'keep' }); const tl = (performance.now() - t) / 20;
t = performance.now(); for (let i = 0; i < 20; i++) K.loadModel(JSON.parse(JSON.stringify(s0.doc)), { tolerances: 'keep' }); const tl0 = (performance.now() - t) / 20;
console.log('load time ms: grown file', tl.toFixed(2), ' original file', tl0.toFixed(2));
