// At what model size does a committed step start carrying the `postcondition-skipped` warning on this machine? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
for (const n of [100, 400, 1600, 3600]) {
    const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 3 }) });
    const side = Math.round(Math.sqrt(n));
    let t = performance.now();
    for (let i = 0; i < n; i++) await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect((i % side) * 3, Math.floor(i / side) * 3, (i % side) * 3 + 2, Math.floor(i / side) * 3 + 2, 0) }, height: 2 });
    const build = performance.now() - t;
    const q = K.query(m), top = q.faceIds().find((f) => (q.face(f).normal?.[2] ?? 0) > 0.5);
    const seen = new Set(); let ms = 0; const N = 6;
    for (let i = 0; i < N; i++) { t = performance.now(); const r = await K.offset(m, { mode: 'push', faceIds: [top], distance: 0.01 }); ms += performance.now() - t; for (const x of r.notices) seen.add(`${x.level}:${x.code}`); if (!r.ok) seen.add('REFUSED ' + r.error.code); }
    t = performance.now(); const v = K.validate(m); const vms = performance.now() - t;
    console.log(`${n} boxes (${q.counts().faceCount} faces, ${q.counts().vertexCount} vertices): built in ${(build / 1000).toFixed(1)} s; push ${(ms / N).toFixed(0)} ms each; notices seen ${JSON.stringify([...seen])}; validate ${vms.toFixed(0)} ms, problems ${v.problems.length}`);
}
