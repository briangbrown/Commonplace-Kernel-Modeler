// History: rough heap cost per undo step, on a 600-face and a 2400-face model. Run with --expose-gc.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const heap = () => { globalThis.gc(); globalThis.gc(); return process.memoryUsage().heapUsed; };
async function measure(boxes, steps, maxStackSize) {
    const h = new K.MeshHistory({ maxStackSize });
    const m = new K.Model({ history: h });
    for (let i = 0; i < boxes; i++) await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(i * 3, 0, i * 3 + 2, 2, 0) }, height: 2 });
    // drop the building steps from the comparison: the stack is full of cuboid steps already; measure the growth of later steps
    const q = K.query(m);
    const tops = q.faceIds().filter((f) => q.face(f).normal[2] > 0.9).slice(0, steps);
    const modelOnly = heap();
    const t = performance.now();
    for (const f of tops) await K.offset(m, { mode: 'push', faceIds: [f], distance: 0.5 });
    const ms = (performance.now() - t) / tops.length;
    const after = heap();
    console.log(`${boxes} boxes (${q.counts().faceCount} faces), maxStackSize ${maxStackSize}: undoCount ${h.undoCount()}, ${tops.length} pushes at ${ms.toFixed(1)} ms each, heap grew ${((after - modelOnly) / 1024).toFixed(0)} KiB = ${((after - modelOnly) / 1024 / tops.length).toFixed(1)} KiB per step`);
    let t2 = performance.now(), n = 0; while (n < tops.length && K.undo(m)) n++; const undoMs = (performance.now() - t2) / n;
    t2 = performance.now(); let r = 0; while (K.redo(m)) r++; const redoMs = (performance.now() - t2) / Math.max(1, r);
    console.log(`   undo ${n} steps at ${undoMs.toFixed(2)} ms each, redo ${r} at ${redoMs.toFixed(2)} ms each, recentSteps sample ${JSON.stringify(h.recentSteps(2))?.slice(0, 200)}`);
    return m;
}
const base = heap();
await measure(100, 40, 1000);
await measure(400, 40, 1000);
await measure(100, 40, 5);
console.log('heap at start MiB', (base / 1048576).toFixed(1), '| now', (heap() / 1048576).toFixed(1));
// model heap per face
{ const before = heap(); const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 1 }) });
  for (let i = 0; i < 400; i++) await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(i * 3, 0, i * 3 + 2, 2, 0) }, height: 2 });
  const after = heap(); console.log(`a 2400-face model with a 1-step history holds about ${((after - before) / 1024).toFixed(0)} KiB = ${((after - before) / 2400).toFixed(0)} bytes per face (${K.query(m).counts().faceCount} faces)`); }
