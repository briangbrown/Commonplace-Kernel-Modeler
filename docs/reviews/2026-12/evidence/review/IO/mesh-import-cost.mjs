// What it costs to turn an imported triangle mesh into kernel faces, the alternative to keeping it
// as reference geometry outside the kernel. One synthetic terrain (an open, bumpy grid: the common
// architect's mesh, a site surface) at three sizes, read with kernel-stl 0.2.0 readStl.
// Each read is stopped after 60 s. Run: nice -n 10 node mesh-import-cost.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = `${HERE}/pkgs/node_modules/@commonplace-technologies`;
const K = await import(`${NM}/kernel/index.js`);
const { readStl } = await import(`${NM}/kernel-stl/index.js`);
await K.loadKernel();

function terrainStl(n, size = 100) {            // n x n cells, 2 n^2 triangles, binary STL in meters
    const tri = 2 * n * n, buf = new ArrayBuffer(84 + tri * 50), dv = new DataView(buf);
    dv.setUint32(80, tri, true);
    const h = (i, j) => 3 * Math.sin(i * 0.37) * Math.cos(j * 0.29) + 1.5 * Math.sin((i + j) * 0.11) + 0.4 * Math.sin(i * 1.7 + j * 2.3);
    const p = (i, j) => [i * size / n, j * size / n, h(i * 40 / n, j * 40 / n)];
    let o = 84;
    const put = (a, b, c) => { o += 12; for (const v of [a, b, c]) for (const x of v) { dv.setFloat32(o, x, true); o += 4; } o += 2; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { put(p(i, j), p(i + 1, j), p(i + 1, j + 1)); put(p(i, j), p(i + 1, j + 1), p(i, j + 1)); }
    return new Uint8Array(buf);
}
const report = [];
for (const n of [25, 50, 100]) {
    const bytes = terrainStl(n), row = { triangles: 2 * n * n, stlBytes: bytes.length };
    for (const [label, opts] of [['asTriangles', { fit: false }], ['fitted', {}]]) {
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(new Error('stopped after 60 s')), 60000);
        const heap0 = process.memoryUsage().heapUsed, t0 = performance.now();
        try {
            const r = await readStl(bytes, { units: 'm', signal: ctl.signal, ...opts });
            const ms = +(performance.now() - t0).toFixed(0);
            if (!r.ok) row[label] = { ms, refused: r.error?.message };
            else {
                const faces = r.bodies.reduce((a, b) => a + K.query(b.model).counts().faceCount, 0);
                const t1 = performance.now();
                let displayTriangles = 0;
                for (const b of r.bodies) { const fr = K.tessellate(b.model).frame({ curvature: false, faceDebug: false }); for (const f of fr.faces ?? fr) displayTriangles += f.positions.length / 9; }
                const tessMs = +(performance.now() - t1).toFixed(0);
                const t2 = performance.now();
                const saved = r.bodies.reduce((a, b) => a + JSON.stringify(K.saveModel(b.model)).length, 0);
                row[label] = { ms, bodies: r.bodies.length, kernelFaces: faces, firstDisplayMs: tessMs, displayTriangles, saveMs: +(performance.now() - t2).toFixed(0), savedJsonBytes: saved, heapGrowthMB: +((process.memoryUsage().heapUsed - heap0) / 1e6).toFixed(0) };
            }
        } catch (e) { row[label] = { ms: +(performance.now() - t0).toFixed(0), stopped: String(e.message || e) }; }
        clearTimeout(timer);
        if (row[label].stopped) break;
    }
    report.push(row);
    console.log(JSON.stringify(row));
    if (Object.values(row).some((v) => v && v.stopped)) break;
}
fs.writeFileSync(`${HERE}/out-mesh-import-cost.json`, JSON.stringify(report, null, 2));
