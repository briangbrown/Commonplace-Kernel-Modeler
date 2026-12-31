// Second question: geometry CREATED after a model was first loaded. Is it stored twice (mesh + lineage record)?
import zlib from 'node:zlib';
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const mk = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
const box = (m, i) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[2 * i, 0, 0], [2 * i + 1, 0, 0], [2 * i + 1, 1, 0], [2 * i, 1, 0]] }, height: 1 });
const sz = (m) => { const d = K.saveModel(m), t = JSON.stringify(d); return { chars: t.length, gzip: zlib.gzipSync(t).length, mesh: JSON.stringify(d.mesh).length, since: d.since ? JSON.stringify(d.since).length : 0, sinceEdits: d.since?.edits ? JSON.stringify(d.since.edits).length : 0, sinceBecame: d.since?.became ? JSON.stringify(d.since.became).length : 0, doc: d }; };
const N = 200;
// fresh: never loaded
const a = mk(); for (let i = 0; i < N; i++) await box(a, i);
const A = sz(a);
// loaded when it held one box, then the other 199 are drawn
const seed = mk(); await box(seed, 0);
const b = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(seed))), { tolerances: 'keep' }).model;
for (let i = 1; i < N; i++) await box(b, i);
const B = sz(b);
const show = ({ doc, ...r }) => r;
console.log(`${N} boxes, never loaded          :`, show(A));
console.log(`${N} boxes, 199 drawn after a load :`, show(B));
console.log('ratio chars', (B.chars / A.chars).toFixed(2), 'ratio gzip', (B.gzip / A.gzip).toFixed(2));
// load time of each
const time = (doc) => { const text = JSON.stringify(doc); const ts = []; for (let i = 0; i < 9; i++) { const t = performance.now(); const r = K.loadModel(JSON.parse(text), { tolerances: 'keep' }); ts.push(performance.now() - t); if (!r.ok) throw new Error('load'); } ts.sort((x, y) => x - y); return { min: +ts[0].toFixed(1), median: +ts[4].toFixed(1) }; };
console.log('parse+load ms never-loaded', time(A.doc), ' loaded-then-built', time(B.doc));
// and one more round trip: is the record carried forward again?
const c = K.loadModel(JSON.parse(JSON.stringify(B.doc)), { tolerances: 'keep' }).model;
await box(c, N);
console.log('after one more load and one more box:', show(sz(c)));
