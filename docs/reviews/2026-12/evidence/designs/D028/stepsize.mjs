// writeStep for many placements of box-based definitions, without baking. Node.
import { createRequire } from 'node:module';
const K = await import('../KB/node_modules/@commonplace-technologies/kernel/' + createRequire(import.meta.url)('../KB/node_modules/@commonplace-technologies/kernel/package.json').exports['.'].default?.replace?.('./', '') ).catch(async () => import('@commonplace-technologies/kernel'));
const { writeStep, readStep } = await import('@commonplace-technologies/kernel-step');
const { writeStl } = await import('@commonplace-technologies/kernel-stl');
await K.loadKernel();
const model = new K.Model();
const faces = +process.argv[3] || 96;
for (let i = 0; i < faces / 6; i++) { const x = (i % 4) * 2, y = Math.floor(i / 4) * 2; const r = await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 }); if (!r.ok) throw new Error(r.error.message); }
const n = +process.argv[2]; const items = Array.from({ length: n }, (_, i) => ({ model, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (i % 50) * 10, Math.floor(i / 50) * 10, 0, 1] }));
let t = performance.now(); const s = writeStep(items, { name: 'House', timestamp: new Date(0) }); const ms = performance.now() - t;
t = performance.now(); const l = writeStl(items); const ms2 = performance.now() - t;
console.log(JSON.stringify({ placements: n, facesEach: K.query(model).counts().faceCount, placedFaces: n * faces, stepMB: +(s.text.length / 1e6).toFixed(1), stepMs: Math.round(ms), stlMB: +(l.bytes.length / 1e6).toFixed(1), stlMs: Math.round(ms2), heapMB: Math.round(process.memoryUsage().heapUsed / 1e6), ledger: s.ledger.map((e) => e.effect + ' ' + e.subject + ' ' + e.detail).slice(0, 4) }));
