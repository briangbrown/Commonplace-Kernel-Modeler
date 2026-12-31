// Save and load time against size, past what is quick to build: the 400-box save replicated k times
// with renamed ids (coincident copies in one model; synthetic, for I/O scaling only).
// Run: node scale.mjs
import zlib from 'node:zlib';
import { K, boxes, time } from './shapes.mjs';

const tb = performance.now();
const m = await boxes(400);
console.log('built 400 boxes with 400 draw.cuboid calls in', Math.round(performance.now() - tb), 'ms');
const base = K.saveModel(m);
const text0 = JSON.stringify(base);
const tag = base.mesh.vertices[0].id.split('_')[0];
const merged = (k) => {
    const out = { ...base, mesh: { vertices: [], halfEdges: [], faces: [], carriers: [], carrierOfFace: [], carrierOfHalfEdge: [] } };
    delete out.version;
    for (let i = 0; i < k; i++) {
        const copy = JSON.parse(text0.replaceAll(tag, 'y' + i.toString(36).padStart(7, '0')));
        for (const key of Object.keys(out.mesh)) out.mesh[key].push(...(copy.mesh[key] || []));
    }
    return out;
};
console.log('| copies | faces | JSON MB | JSON.stringify ms | JSON.parse ms | loadModel ms | saveModel ms | gzip ms | gzip MB | brotli q5 ms | brotli q5 MB |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
for (const k of [1, 4, 10]) {
    const doc = merged(k);
    const str = time(() => JSON.stringify(doc), 3), text = str.out;
    const parse = time(() => JSON.parse(text), 3);
    const parsed = JSON.parse(text);
    const t0 = performance.now(); const L = K.loadModel(parsed, { tolerances: 'keep' }); const loadMs = performance.now() - t0;
    if (!L.ok) { console.log('load refused', L.error); continue; }
    const save = time(() => K.saveModel(L.model), 3);
    const g0 = performance.now(); const gz = zlib.gzipSync(text); const gzMs = performance.now() - g0;
    const b0 = performance.now(); const br = zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); const brMs = performance.now() - b0;
    console.log(`| ${k} | ${K.query(L.model).counts().faceCount} | ${(text.length / 1e6).toFixed(2)} | ${str.ms.toFixed(1)} | ${parse.ms.toFixed(1)} | ${loadMs.toFixed(1)} | ${save.ms.toFixed(1)} | ${gzMs.toFixed(0)} | ${(gz.length / 1e6).toFixed(2)} | ${brMs.toFixed(0)} | ${(br.length / 1e6).toFixed(2)} |`);
}
console.log('heap used MB', Math.round(process.memoryUsage().heapUsed / 1e6));
