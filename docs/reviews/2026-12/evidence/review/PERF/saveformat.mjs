// What is in a saved model? Runs the kernel in Node (same package the app bundles).
import zlib from 'node:zlib';
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 });
const d = K.saveModel(m);
const text = JSON.stringify(d);
console.log('one box: chars', text.length, 'gzip', zlib.gzipSync(text).length);
console.log('top-level keys:', Object.keys(d));
const sizeOf = (o) => JSON.stringify(o)?.length ?? 0;
for (const k of Object.keys(d)) console.log('  ', k.padEnd(16), sizeOf(d[k]));
if (d.mesh) { console.log('mesh keys:'); for (const k of Object.keys(d.mesh)) console.log('    ', k.padEnd(18), String(sizeOf(d.mesh[k])).padStart(7), Array.isArray(d.mesh[k]) ? `array[${d.mesh[k].length}]` : typeof d.mesh[k]); }
const first = (a) => Array.isArray(a) ? JSON.stringify(a[0]) : JSON.stringify(a).slice(0, 300);
for (const k of Object.keys(d.mesh)) if (Array.isArray(d.mesh[k]) && d.mesh[k].length) console.log(`\nmesh.${k}[0] =`, first(d.mesh[k]).slice(0, 600));
