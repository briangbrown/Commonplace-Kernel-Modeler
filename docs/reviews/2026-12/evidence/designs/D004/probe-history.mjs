// D004 probe: what the kernel's history does around a refused verb, a full stack, and several models.
// Node 22, kernel 0.2.0 from the application's node_modules (read-only). Run: node probe-history.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const FT = 0.3048;
const P = (x, y, z) => [x * FT, y * FT, z * FT];
const rect = (x0, y0, x1, y1, z = 0) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
const vol = (m) => { const mp = K.query(m).massProperties(); return mp ? +(mp.volume / FT ** 3).toFixed(3) : null; };
const top = (m) => { const q = K.query(m); return q.faceIds().find((id) => { const f = q.face(id); return f && f.normal && f.normal[2] > 0.9; }); };
const box = async (m, x = 0) => { const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x, 0, x + 4, 4) }, height: 4 * FT }); if (!r.ok) throw new Error(r.error.code); return r; };
const loaded = (m) => { const r = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }); if (!r.ok) throw new Error('load'); return r.model; };
const undoAll = (m) => { let n = 0; while (K.undo(m)) n++; return n; };
const log = (...a) => console.log(...a);

for (const kind of ['new', 'loaded']) {
  log(`\n== 1. A refused verb after an undo: is the undone step still redoable? (${kind} model)`);
  for (const [name, bad] of [
    ['unknown face id', (m) => K.offset(m, { mode: 'push', faceIds: ['no-such-face'], distance: 1 * FT })],
    ['push far past the opposite face', (m) => K.offset(m, { mode: 'push', faceIds: [top(m)], distance: -100 * FT })],
    ['dry run of a valid push', (m) => K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 1 * FT }, { dryRun: true })],
  ]) {
    let m = new K.Model(); await box(m); if (kind === 'loaded') m = loaded(m);
    const r1 = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 3 * FT });
    const v1 = vol(m);
    const u = K.undo(m); const v0 = vol(m);
    const r2 = await bad(m);
    const v2 = vol(m);
    const re = K.redo(m); const v3 = vol(m);
    log(`  ${name.padEnd(34)} push ok=${r1.ok} vol ${v1} | undo ${u} vol ${v0} | then: ok=${r2.ok} code=${r2.error?.code ?? '-'} vol ${v2} | redo ${re} vol ${v3}`);
  }
}

log('\n== 2. A refused verb on a full stack: does the oldest step drop? (loaded model, 50 steps kept)');
{
  let m = new K.Model(); await box(m); m = loaded(m);
  let ok = 0; for (let i = 0; i < 50; i++) { const r = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 0.1 * FT }); if (r.ok) ok++; }
  const bad = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: -100 * FT });
  const bad2 = await K.offset(m, { mode: 'push', faceIds: ['no-such-face'], distance: 1 * FT });
  const dry = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 0.1 * FT }, { dryRun: true });
  log(`  50 pushes ok=${ok}; refused push code=${bad.error?.code}; refused id code=${bad2.error?.code}; dry run ok=${dry.ok}; undo steps then available: ${undoAll(m)}; volume back at ${vol(m)}`);
  let m2 = new K.Model(); await box(m2); m2 = loaded(m2);
  for (let i = 0; i < 53; i++) await K.offset(m2, { mode: 'push', faceIds: [top(m2)], distance: 0.1 * FT });
  log(`  53 pushes, no refusal: undo steps available: ${undoAll(m2)}; volume back at ${vol(m2)} (64 would be the loaded state)`);
}

log('\n== 3. Several models: each history is its own');
{
  let a = new K.Model(); await box(a); a = loaded(a);
  let b = new K.Model(); await box(b, 10); b = loaded(b);
  const before = JSON.stringify(K.query(a).faceIds().sort());
  const ra = await K.offset(a, { mode: 'push', faceIds: [top(a)], distance: 2 * FT });
  const rb = await K.offset(b, { mode: 'push', faceIds: [top(b)], distance: -100 * FT });
  const ua = K.undo(a);
  log(`  call on A ok=${ra.ok}; call on B refused code=${rb.error?.code}; undo(A)=${ua}; A volume ${vol(a)}, same face ids: ${before === JSON.stringify(K.query(a).faceIds().sort())}; B volume ${vol(b)}; undo(B)=${K.undo(b)}`);
  // redo on A survives a commit on B
  await K.offset(a, { mode: 'push', faceIds: [top(a)], distance: 2 * FT }); K.undo(a);
  const cb = await K.offset(b, { mode: 'push', faceIds: [top(b)], distance: 1 * FT });
  log(`  A undone, then a commit on B ok=${cb.ok}: redo(A)=${K.redo(a)}; A volume ${vol(a)}`);
  // one shared history: the same sequence
  const h = new K.MeshHistory({ maxStackSize: 100 });
  const c = new K.Model({ history: h }), d = new K.Model({ history: h });
  await box(c); await box(d, 10);
  await K.offset(c, { mode: 'push', faceIds: [top(c)], distance: 2 * FT }); K.undo(c);
  const cd = await K.offset(d, { mode: 'push', faceIds: [top(d)], distance: 1 * FT });
  log(`  shared history: C undone, then a commit on D ok=${cd.ok}: redo(C)=${K.redo(c)}; C volume ${vol(c)}`);
}

log('\n== 4. Replacing a step: undo, then a new verb; and what a later refusal leaves');
{
  let m = new K.Model(); await box(m); m = loaded(m);
  await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 3 * FT });           // the step to replace
  const vStep = vol(m);
  K.undo(m);
  const vBase = vol(m);
  const first = await K.draw.line(m, { points: [P(0, 0, 4), P(4, 4, 4)] });             // a first verb of the replacement succeeds
  const facesAfterFirst = K.query(m).counts().faceCount;
  const second = await K.offset(m, { mode: 'push', faceIds: ['no-such-face'], distance: 1 * FT }); // its second verb is refused
  const back = K.undo(m);                                                               // take the first verb back
  const facesAfterBack = K.query(m).counts().faceCount; const vBack = vol(m);
  const re = K.redo(m);                                                                 // can the replaced step come back?
  const facesAfterRedo = K.query(m).counts().faceCount; const vRedo = vol(m);
  log(`  replaced step volume ${vStep}; after its undo ${vBase}; first verb ok=${first.ok} (faces ${facesAfterFirst}); second refused code=${second.error?.code}; undo of the first=${back} (faces ${facesAfterBack}, volume ${vBack}); redo=${re} (faces ${facesAfterRedo}, volume ${vRedo}; ${vStep} would be the replaced step)`);
}

const text = (m) => JSON.stringify(K.saveModel(m).mesh);
log('\n== 5. A transaction across two definitions, refused at its last call, taken back call by call');
{
  let a = new K.Model(); await box(a); a = loaded(a);
  let b = new K.Model(); await box(b, 10); b = loaded(b);
  const a0 = text(a), b0 = text(b);
  const journal = [];
  const call = async (m, run) => { const r = await run(m); if (r.ok) journal.push(m); return r; };
  const r1 = await call(a, (m) => K.draw.line(m, { points: [P(0, 0, 4), P(4, 4, 4)] }));
  const r2 = await call(a, (m) => K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds().find((id) => (K.query(m).face(id).normal?.[2] ?? 0) > 0.9)], distance: 2 * FT }));
  const r3 = await call(b, (m) => K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 1 * FT }));
  const r4 = await call(b, (m) => K.offset(m, { mode: 'push', faceIds: [top(m)], distance: -100 * FT }));
  const undone = []; while (journal.length) undone.push(K.undo(journal.pop()));
  log(`  calls ok: ${[r1, r2, r3, r4].map((r) => r.ok).join(', ')} (last code ${r4.error?.code}); undo results: ${undone.join(', ')}; A text equal to before: ${text(a) === a0}; B text equal to before: ${text(b) === b0}`);
}

log('\n== 6. A group of 60 steps on a loaded model, undone from a form saved at its start');
{
  let m = new K.Model(); await box(m); m = loaded(m);
  const t0 = performance.now(); const saved = K.saveModel(m); const tSave = performance.now() - t0;
  const before = text(m);
  let ok = 0; for (let i = 0; i < 60; i++) { const r = await K.offset(m, { mode: 'push', faceIds: [top(m)], distance: 0.1 * FT }); if (r.ok) ok++; }
  const byKernel = undoAll(m); const vKernel = vol(m); const equalByKernel = text(m) === before;
  const r = K.loadModel(saved, { tolerances: 'keep' });
  log(`  60 pushes ok=${ok}; kernel undo steps available: ${byKernel}, volume then ${vKernel}, text equal to the start: ${equalByKernel}; loading the saved form: ok=${r.ok}, text equal to the start: ${text(r.model) === before}, undo on it: ${K.undo(r.model)}; saveModel took ${tSave.toFixed(2)} ms on 6 faces`);
}
