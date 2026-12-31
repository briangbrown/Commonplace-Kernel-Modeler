const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const ok = (r, w) => { if (!r.ok) { console.log('REFUSED', w, r.error.code, r.error.message); return null; } return r; };
const T = (x, y, z) => ({ elements: [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1] });
const boxModel = async (o, s) => { const m = new K.Model(); const [x,y,z] = o, [a,b,c] = s;
  const r = ok(await K.draw.rectangle(m, { corners: [[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]] }), 'base'); ok(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: c }), 'push'); return m; };
const cyl = async (o, r, h) => { const m = new K.Model(); const c = ok(await K.draw.circle(m, { center: o, radius: r, normal: [0,1,0] }), 'c'); ok(await K.offset(m, { mode: 'push', faceIds: [c.created.faces[0]], distance: h }), 'p'); return m; };
const stat = (m) => { const q = K.query(m); const b = q.bodies(); const v = K.validate(m); return { faces: q.faceIds().length, bodies: b.length, closed: b.every(x => x.closed), vol: +(q.massProperties()?.volume ?? NaN).toFixed(5), p: v.problems.length }; };
const ids = (m) => new Set(K.query(m).faceIds());
const same = (a, b) => [...a].filter(x => b.has(x)).length;

for (const [name, mk] of [['rect', () => boxModel([1,-0.1,1],[1,0.5,1])], ['round', () => cyl([1.5,-0.1,1.5], 0.5, 0.5)]]) {
  console.log('---', name, 'cut, then filled back with the piece removed');
  const wall = await boxModel([0,0,0],[20,0.3,3]); const f0 = ids(wall); console.log('wall', stat(wall));
  const cutter = await mk(); console.log('cutter', stat(cutter));
  const plug = wall.clone(); const pi = ok(await K.intersect(plug, { other: cutter }), 'intersect'); console.log('plug', stat(plug), pi?.value);
  const c = ok(await K.subtract(wall, { other: cutter }, { exactOnly: true }), 'subtract'); console.log('cut', stat(wall), c?.value);
  const u = ok(await K.unite(wall, { other: plug }, { exactOnly: true }), 'unite back'); { const q = K.query(wall); const rim = q.edgeIds().filter(e => { const x = q.edge(e); if (x.faceIds.length !== 2) return false; const [a,b] = x.faceIds.map(i => q.face(i)); return a.flat && b.flat && Math.abs(a.normal[0]*b.normal[0]+a.normal[1]*b.normal[1]+a.normal[2]*b.normal[2]) > 1-1e-9; }); if (rim.length) { ok(await K.erase(wall, { entityIds: rim }), 'rim'); console.log('rim edges erased', rim.length); } } console.log('filled', stat(wall), 'wall faces kept', same(f0, ids(wall)), 'of', f0.size, u?.value);
}
console.log('--- cost: n cuts from one wall, kept uncut form, recut all');
for (const n of [8, 20, 50]) {
  const base = await boxModel([0,0,0],[2*n+2,0.3,3]);
  const cutter = await boxModel([1,-0.1,1],[1,0.5,1]);
  const wall = base.clone(); const t = performance.now(); let bad = 0;
  for (let k = 0; k < n; k++) { const o = cutter.clone(); ok(await K.move(o, { matrix: T(2*k,0,0) }), 'mv'); if (!ok(await K.subtract(wall, { other: o }, { exactOnly: true }), 'sub')) bad++; }
  const one = performance.now() - t;
  // all cutters in one operand
  const w2 = base.clone(); const all = cutter.clone(); const t1 = performance.now();
  for (let k = 1; k < n; k++) { const o = cutter.clone(); await K.move(o, { matrix: T(2*k,0,0) }); ok(await K.unite(all, { other: o }), 'join'); }
  const tj = performance.now() - t1; const t2 = performance.now(); ok(await K.subtract(w2, { other: all }, { exactOnly: true }), 'sub all'); 
  const same2 = same(ids(base), ids(wall));
  console.log(n, 'cuts one by one ms', one.toFixed(0), 'refused', bad, stat(wall), '| joined ms', tj.toFixed(0), 'one cut ms', (performance.now()-t2).toFixed(0), stat(w2), '| base faces kept', same2);
}
console.log('--- a corner wall (L), a wall with paint-like divided face, and a cutter that misses');
{
  const wall = await boxModel([0,0,0],[6,0.3,3]); const miss = await boxModel([10,0,0],[1,1,1]);
  const r = await K.subtract(wall, { other: miss }, { exactOnly: true }); console.log('miss', r.ok, r.error?.code, r.created, r.became?.faces?.length, r.notices);
}
