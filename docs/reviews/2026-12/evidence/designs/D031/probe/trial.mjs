// What a trial does to undo and redo when it runs on the live model and is taken back, and when it runs on a copy.
// Node 22, kernel 0.2.0 from the application's node_modules (read-only). Run: node trial.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x, y) => [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]];
const box = async (m, x = 0, y = 0) => { const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x, y) }, height: 1 }); if (!r.ok) throw new Error(r.error.code); };
const vol = (m) => +K.query(m).massProperties().volume.toFixed(4);
const top = (m) => { const q = K.query(m); return q.faceIds().find((id) => { const f = q.face(id); return f?.normal && f.normal[2] > 0.9; }); };
const push = (m, d, id = top(m)) => K.offset(m, { mode: 'push', faceIds: [id], distance: d });
const load = (m) => { const r = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }); if (!r.ok) throw new Error('load'); return r.model; };
const steps = (m) => { let n = 0; while (K.undo(m)) n++; return n; };
const ids = (m) => JSON.stringify([...K.query(m).faceIds()].sort());

console.log('1. A step waits for Redo (push 3 m, then Undo), and a trial push of 1 m runs');
for (const way of ['on the live model, taken back', 'on a clone', 'on a saved and loaded copy']) {
  const m = new K.Model(); await box(m); await push(m, 3); K.undo(m); const before = vol(m);
  if (way.startsWith('on the live')) { await push(m, 1); K.undo(m); } else { const c = way.includes('clone') ? m.clone() : load(m); const same = ids(c) === ids(m); const r = await push(c, 1); if (!r.ok || !same) throw new Error('copy differs'); }
  const re = K.redo(m); console.log(`   ${way}: volume before ${before}, Redo answers ${re}, volume then ${vol(m)} (4 is right)`);
}
console.log('2. A loaded model with a full history of 50 pushes, and a trial of 3 pushes');
for (const way of ['on the live model, taken back', 'on a clone']) {
  let m = new K.Model(); await box(m); m = load(m); for (let i = 0; i < 50; i++) await push(m, 0.1);
  const t = way.startsWith('on the live') ? m : m.clone(); for (let i = 0; i < 3; i++) await push(t, 0.1); if (t === m) for (let i = 0; i < 3; i++) K.undo(m);
  console.log(`   ${way}: undo steps left ${steps(m)}, volume at the end ${vol(m)} (1 is right)`);
}
console.log('3. Same answer on a copy as on the live model? And the cost');
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const n of [10, 100, 400]) {
  let m = new K.Model(); for (let i = 0; i < n; i++) await box(m, (i % 20) * 3, Math.floor(i / 20) * 3); m = load(m); const id = top(m);
  const t = { clone: [], 'save and load': [], push: [], 'push on a clone': [] }; let equal = true;
  for (let i = 0; i < 7; i++) {
    let a = performance.now(); const c = m.clone(); t.clone.push(performance.now() - a);
    a = performance.now(); load(m); t['save and load'].push(performance.now() - a);
    a = performance.now(); const r1 = await push(c, 0.5, id); t['push on a clone'].push(performance.now() - a);
    a = performance.now(); const r2 = await push(m, 0.5, id); t.push.push(performance.now() - a);
    equal &&= r1.ok && r2.ok && vol(c) === vol(m) && ids(c) === ids(m); K.undo(m);
  }
  console.log(`   ${n * 6} faces: same volume and face ids ${equal}; median ms: ` + Object.entries(t).map(([k, v]) => k + ' ' + med(v).toFixed(1)).join(', '));
}
