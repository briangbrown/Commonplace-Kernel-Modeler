// E6: how big is a snapshot of one definition (saveModel JSON, raw and gzip -9) at about 10, 100 and 1000 faces,
// against the size of the operations that built it. Two shapes: (a) a wall with windows cut through it
// (6 + 4n faces, two big faces with n holes each), (b) separate boxes (6n faces). Writes the models for E7.
// node e6-sizes.mjs            (about 10 and 100 faces)
// node e6-sizes.mjs big        (adds about 1000 faces)
import { writeFileSync } from 'node:fs';
import { K, load, newModel, must, summary, gz } from './lib.mjs';
await load('ana');
const big = process.argv[2] === 'big';
const dir = new URL('./', import.meta.url);

async function wall(n) { // a 0.3 thick wall, windows 0.6 x 0.9 on a 1.0 grid, 25 per row
    const m = newModel(), ops = [];
    const cols = Math.min(n, 25), rows = Math.ceil(n / 25);
    const run = async (verb, params) => { const fn = verb.startsWith('draw.') ? K.draw[verb.slice(5)] : K[verb]; const t = performance.now(); const r = must(await fn(m, params), verb); ops.push({ verb, params, ms: performance.now() - t }); return r; };
    let r = await run('draw.rectangle', { corners: [[0, 0, 0], [cols + 0.4, 0, 0], [cols + 0.4, 0.3, 0], [0, 0.3, 0]] });
    await run('offset', { mode: 'push', faceIds: [r.created.faces[0]], distance: rows * 1.5 + 0.4 });
    for (let i = 0; i < n; i++) {
        const x = 0.4 + (i % 25), z = 0.5 + Math.floor(i / 25) * 1.5;
        r = await run('draw.rectangle', { corners: [[x, 0, z], [x + 0.6, 0, z], [x + 0.6, 0, z + 0.9], [x, 0, z + 0.9]] });
        await run('offset', { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.3 });
    }
    return { m, ops };
}
async function boxes(n) {
    const m = newModel(), ops = [];
    for (let i = 0; i < n; i++) {
        const x = (i % 20) * 2, y = Math.floor(i / 20) * 2;
        const params = { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 };
        const t = performance.now(); must(await K.draw.cuboid(m, params), 'cuboid'); ops.push({ verb: 'draw.cuboid', params, ms: performance.now() - t });
    }
    return { m, ops };
}

const rows = [];
async function measure(name, build) {
    const t0 = performance.now();
    const { m, ops } = await build();
    const buildMs = performance.now() - t0;
    const doc = K.saveModel(m);
    const text = JSON.stringify(doc);
    const opText = JSON.stringify(ops.map(({ verb, params }) => ({ verb, params })));
    const s = summary(m);
    const lineageBytes = text.length - JSON.stringify(doc, (k, v) => (k === 'lineage' ? undefined : v)).length;
    rows.push({
        model: name, faces: s.faces, edges: s.edges, vertices: s.vertices, problems: s.problems,
        snapshotBytes: text.length, snapshotGzip: gz(text), bytesPerFace: Math.round(text.length / s.faces), lineageBytes,
        ops: ops.length, opLogBytes: opText.length, opLogGzip: gz(opText), meanOpBytes: Math.round(opText.length / ops.length),
        snapshotOverLog: +(text.length / opText.length).toFixed(1),
        buildMs: Math.round(buildMs), meanOpMs: +(buildMs / ops.length).toFixed(2), slowestOpMs: +Math.max(...ops.map((o) => o.ms)).toFixed(1), lastOpMs: +ops.at(-1).ms.toFixed(1),
    });
    writeFileSync(new URL(`e6-${name}.json`, dir), text);
}

await measure('warmup', () => boxes(3)); rows.length = 0;
await measure('wall-1', () => wall(1));        // 10 faces
await measure('wall-24', () => wall(24));      // 102 faces
await measure('boxes-2', () => boxes(2));      // 12 faces
await measure('boxes-17', () => boxes(17));    // 102 faces
if (big) {
    await measure('boxes-167', () => boxes(167));  // 1002 faces
    await measure('wall-249', () => wall(249));    // 1002 faces
}
console.table(rows.map(({ model, faces, edges, vertices, problems, snapshotBytes, snapshotGzip, bytesPerFace, lineageBytes }) => ({ model, faces, edges, vertices, problems, snapshotBytes, snapshotGzip, bytesPerFace, lineageBytes })));
console.table(rows.map(({ model, ops, opLogBytes, opLogGzip, meanOpBytes, snapshotOverLog, buildMs, meanOpMs, slowestOpMs, lastOpMs }) => ({ model, ops, opLogBytes, opLogGzip, meanOpBytes, snapshotOverLog, buildMs, meanOpMs, slowestOpMs, lastOpMs })));
writeFileSync(new URL(`e6-rows${big ? '-big' : ''}.json`, dir), JSON.stringify(rows, null, 1));
