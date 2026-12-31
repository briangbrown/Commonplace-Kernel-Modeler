const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const ok = (r, w) => { if (!r.ok) { console.log('REFUSED', w, r.error.code, r.error.message); return null; } return r; };
const newWall = async (L = 20, H = 3, T = 0.3) => {
  const m = new K.Model();
  const r = ok(await K.draw.rectangle(m, { corners: [[0,0,0],[L,0,0],[L,T,0],[0,T,0]] }), 'base');
  ok(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: H }), 'push');
  return m;
};
const stat = (m) => { const q = K.query(m); const b = q.bodies(); return { faces: q.faceIds().length, bodies: b.length, closed: b.every(x => x.closed), vol: +(q.massProperties()?.volume ?? NaN).toFixed(4), problems: K.validate(m)?.problems?.length ?? K.validate(m)?.length ?? JSON.stringify(K.validate(m)).slice(0,120) }; };
const front = (m) => { const q = K.query(m); return q.faceIds().filter(f => { const x = q.face(f); return x.outline.every(v => Math.abs(q.position(v)[1]) < 1e-9); }); };
const outlinePts = (m, f) => { const q = K.query(m); return q.face(f).outline.map(v => q.position(v)); };

console.log('--- 1. copy a rectangle outline along a wall by redrawing it');
{
  const m = await newWall(); const q = K.query(m);
  const vol0 = stat(m);
  const w = ok(await K.draw.rectangle(m, { corners: [[1,0,1],[2,0,1],[2,0,2],[1,0,2]] }), 'win');
  const src = w.created.faces[0]; const pts = outlinePts(m, src);
  const t = performance.now(); const made = [];
  for (let k = 1; k <= 7; k++) { const r = ok(await K.draw.line(m, { points: pts.map(p => [p[0] + 2 * k, p[1], p[2]]), closed: true }), 'copy ' + k); if (r) made.push(r.created.faces.length); }
  console.log(vol0, stat(m), 'made', made, 'front faces', front(m).length, 'ms', (performance.now() - t).toFixed(1));
  const all = front(m).filter(f => q.face(f).outline.length === 4 && q.face(f).holes.length === 0 );
  let pushed = 0; for (const f of all) { const r = ok(await K.offset(m, { mode: 'push', faceIds: [f], distance: -0.3 }), 'push'); if (r) pushed++; }
  console.log('pushed through', pushed, stat(m), 'expected', 20*0.3*3 - 8*0.3);
}
console.log('--- 2. outline with an arc, and a circle');
{
  const m = await newWall(); const q = K.query(m);
  ok(await K.draw.line(m, { points: [[1,0,1.5],[1,0,0.5],[2,0,0.5],[2,0,1.5]] }), 'l');
  const a = ok(await K.draw.arcTwoPoint(m, { start: [2,0,1.5], end: [1,0,1.5], bulge: [1.5,0,2] }), 'arc');
  console.log('arched face made', a?.created.faces.length, stat(m));
  const f = a.created.faces[0]; console.log('face record keys', Object.keys(q.face(f)), 'edges', q.face(f).edgeIds.map(e => q.edge(e)).map(e => ({ curve: e.curve, keys: Object.keys(e).join(',') })).slice(0,4));
  // copy: lines first, then arc, moved 3 m
  const d = 3; ok(await K.draw.line(m, { points: [[1+d,0,1.5],[1+d,0,0.5],[2+d,0,0.5],[2+d,0,1.5]] }), 'l2');
  const b = ok(await K.draw.arcTwoPoint(m, { start: [2+d,0,1.5], end: [1+d,0,1.5], bulge: [1.5+d,0,2] }), 'arc2');
  console.log('copy made', b?.created.faces.length, stat(m));
  const c = ok(await K.draw.circle(m, { center: [8,0,1.5], radius: 0.4, normal: [0,-1,0] }), 'circle'); console.log('circle made', c?.created.faces.length, stat(m));
}
console.log('--- 3. a face with a hole (frame) copied by outline then hole');
{
  const m = await newWall(); const q = K.query(m);
  ok(await K.draw.rectangle(m, { corners: [[1,0,1],[2,0,1],[2,0,2],[1,0,2]] }), 'o');
  ok(await K.draw.rectangle(m, { corners: [[1.1,0,1.1],[1.9,0,1.1],[1.9,0,1.9],[1.1,0,1.9]] }), 'i');
  const ring = front(m).find(f => q.face(f).holes.length === 1 && Math.abs(q.position(q.face(f).outline[0])[0] - 1.5) < 0.6);
  console.log('ring', !!ring, q.face(ring)?.holes);
  const loops = [q.face(ring).outline, ...q.face(ring).holes].map(l => l.map(v => q.position(v)));
  const n = []; for (const l of loops) { const r = ok(await K.draw.line(m, { points: l.map(p => [p[0]+3,p[1],p[2]]), closed: true }), 'loop'); n.push(r?.created.faces.length); }
  console.log('loops made', n, stat(m));
}
console.log('--- 4. copy a loose sheet into empty space, two adjacent faces, and an open box');
{
  const m = new K.Model(); const q = K.query(m);
  ok(await K.draw.rectangle(m, { corners: [[0,0,0],[4,0,0],[4,3,0],[0,3,0]] }), 'r'); ok(await K.draw.line(m, { points: [[2,0,0],[2,3,0]] }), 'd');
  const fs = q.faceIds().map(f => outlinePts(m, f));
  for (const p of fs) ok(await K.draw.line(m, { points: p.map(x => [x[0], x[1], x[2]+2]), closed: true }), 'c');
  console.log('two adjacent faces copied', stat(m));
  const w = await newWall(4, 3, 3); const wq = K.query(w); const ff = wq.faceIds().map(f => outlinePts(w, f));
  let made = 0; for (const p of ff) { const r = ok(await K.draw.line(w, { points: p.map(x => [x[0] + 10, x[1], x[2]]), closed: true }), 'c'); made += r?.created.faces.length || 0; }
  console.log('box copied face by face', made, stat(w), 'expected vol', 72);
}
console.log('--- 5. copy a loose solid with unite, disjoint, and beside an open sheet');
{
  const m = await newWall(4, 3, 3); const other = m.clone(); ok(await K.move(other, { vector: [10,0,0] }), 'move') || ok(await K.move(other, { matrix: [1,0,0,0,0,1,0,0,0,0,1,0,10,0,0,1] }), 'move m');
  const r = ok(await K.unite(m, { other }), 'unite'); console.log('unite disjoint', r?.value, stat(m));
  const s = await newWall(4, 3, 3); ok(await K.draw.rectangle(s, { corners: [[0,20,0],[4,20,0],[4,23,0],[0,23,0]] }), 'sheet');
  const r2 = await K.unite(s, { other: r ? other : m }); console.log('unite beside a sheet', r2.ok, r2.error?.code, r2.value, stat(s));
}
