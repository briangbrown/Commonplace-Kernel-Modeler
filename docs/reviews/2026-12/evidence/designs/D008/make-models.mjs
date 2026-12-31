import fs from 'node:fs';
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
for (const n of [67, 400, 1600]) {
  const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 1 }) }); const t = performance.now();
  for (let i = 0; i < n; i++) { const x = (i % 40) * 2, y = Math.floor(i / 40) * 2;
    const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 + (i % 7) * 0.1 }); if (!r.ok) throw new Error(JSON.stringify(r.error)); }
  const s = K.saveModel(m); fs.writeFileSync(`site/m${n}.json`, JSON.stringify({ format: s.format, formatVersion: s.formatVersion, mesh: s.mesh }));
  console.log(n, 'boxes', Math.round(performance.now() - t), 'ms', fs.statSync(`site/m${n}.json`).size);
}
