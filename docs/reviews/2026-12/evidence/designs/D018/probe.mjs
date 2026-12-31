const base = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/';
const K = await import(base + 'kernel/index.js');
const S = await import(base + 'kernel-step/index.js');
await K.loadKernel({ writer: 'abcdefghijkl' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + r.error?.code + ' ' + r.error?.message); return r; };
const rect = async (m, c, w) => must(await K.draw.rectangle(m, { corners: c }), w);
const mk = () => new K.Model();
const lines = (r) => (r.became?.faces || []).map((b) => ({ kind: b.kind, face: b.face, from: b.from, fromOther: b.fromOther }));
// 1. push a lone sheet, then a wall of the box, then a window
{
  const m = mk(); await rect(m, [[0,0,0],[4,0,0],[4,3,0],[0,3,0]], 'rect');
  const f = K.query(m).faceIds()[0];
  const r = must(await K.offset(m, { mode: 'push', faceIds: [f], distance: 2 }), 'push');
  const q = K.query(m);
  console.log('1a lone sheet pushed:', q.faceIds().length, 'faces; sheet', f, JSON.stringify(lines(r)));
  const top = q.faceIds().find((x) => (q.face(x).normal?.[2] ?? 0) > 0.9);
  const r2 = must(await K.offset(m, { mode: 'push', faceIds: [top], distance: 1 }), 'push2');
  console.log('1b top pushed:', K.query(m).faceIds().length, JSON.stringify(lines(r2)));
  const q2 = K.query(m); const front = q2.faceIds().find((x) => (q2.face(x).normal?.[1] ?? 0) < -0.9);
  const r3 = must(await rect(m, [[1,0,1],[2,0,1],[2,0,2],[1,0,2]], 'win'), 'w');
  console.log('1c window drawn on', front, JSON.stringify(lines(r3)));
  const q3 = K.query(m); const win = q3.faceIds().find((x) => { const p = q3.face(x); return (p.normal?.[1] ?? 0) < -0.9 && Math.abs((p.area ?? 0) - 1) < 1e-6; });
  const before = new Set(q3.faceIds());
  const r4 = must(await K.offset(m, { mode: 'push', faceIds: [win ?? q3.faceIds().at(-1)], distance: -0.5 }), 'recess');
  const q4 = K.query(m);
  console.log('1d recess: win', win, 'new', q4.faceIds().filter((x) => !before.has(x)).length, JSON.stringify(lines(r4)));
}
// 2. sweep
{
  const m = mk(); await rect(m, [[0,0,0],[1,0,0],[1,0,1],[0,0,1]].map(([x,y,z]) => [x-0.5,y,z-0.5]), 'profile');
  const f = K.query(m).faceIds()[0];
  const l = must(await K.draw.line(m, { points: [[0,0,0],[0,4,0],[4,4,0]] }), 'path');
  const r = must(await K.sweep(m, { profileFaceId: f, pathEdgeIds: l.value.halfEdgeIds }), 'sweep');
  console.log('2 sweep:', K.query(m).faceIds().length, 'faces; profile', f, 'kept', !!K.query(m).kindOf(f), JSON.stringify(lines(r)));
}
// 3. the export bridge
const bridge = async (m, colors) => {
  const t0 = performance.now(); const saved = JSON.parse(JSON.stringify(K.saveModel(m))); const t1 = performance.now();
  const faces = saved.mesh.faces; const list = Array.isArray(faces) ? faces : Object.values(faces);
  let n = 0; for (const f of list) { const id = f.id ?? f[0]; const c = colors.get(id); if (c) { (f.id ? f : f[1]).color = c; n++; } }
  const t2 = performance.now(); const loaded = K.loadModel({ format: saved.format, formatVersion: saved.formatVersion, mesh: saved.mesh }); const t3 = performance.now();
  const lm = loaded.model ?? loaded.value?.model ?? loaded.value;
  return { lm, n, saveMs: +(t1 - t0).toFixed(1), loadMs: +(t3 - t2).toFixed(1), keys: Object.keys(list[0]).join() };
};
{
  const m = mk(); must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0,0,0],[4,0,0],[4,3,0],[0,3,0]] }, height: 2 }), 'box');
  const ids = K.query(m).faceIds(); const b = await bridge(m, new Map(ids.map((i) => [i, '#c96f4a'])));
  const text = (r) => typeof r === 'string' ? r : r.text ?? r.step ?? r.value?.text ?? r.value ?? '';
  const w = await S.writeStep([{ model: b.lm }], { name: 'x' }); console.log('3 keys', b.keys, 'result keys', typeof w === 'object' ? Object.keys(w).join() : typeof w);
  const s = String(text(w)); console.log('3 box: colored', b.n, 'STYLED_ITEM', (s.match(/STYLED_ITEM/g) || []).length, 'transparent', /TRANSPAR/.test(s), 'original faces with color', K.query(m).faceIds().filter((i) => K.query(m).face(i).color).length);
}
// 4. cost at 2,400 faces: 400 separate boxes in one model
{
  const m = mk();
  for (let i = 0; i < 400; i++) { const x = (i % 20) * 2, y = Math.floor(i / 20) * 2; must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x,y,0],[x+1,y,0],[x+1,y+1,0],[x,y+1,0]] }, height: 1 }), 'b' + i); }
  const ids = K.query(m).faceIds(); const out = [];
  for (let k = 0; k < 5; k++) { const b = await bridge(m, new Map(ids.map((i) => [i, '#c96f4a']))); const t = performance.now(); const w = await S.writeStep([{ model: b.lm }], { name: 'x' }); out.push([b.saveMs, b.loadMs, +(performance.now() - t).toFixed(0), b.n]); }
  console.log('4 faces', ids.length, 'runs [save, load, writeStep ms, colored]', JSON.stringify(out));
}
