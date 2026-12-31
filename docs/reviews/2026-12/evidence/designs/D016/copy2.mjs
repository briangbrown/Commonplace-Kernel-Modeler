const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const M = (x, y, z) => ({ elements: [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1] });
const ok = (r, w) => { if (!r.ok) { console.log('REFUSED', w, r.error.code, r.error.message); return null; } return r; };
const box = async (m, o, s) => { const [x,y,z] = o, [a,b,c] = s; const r = ok(await K.draw.rectangle(m, { corners: [[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]] }), 'base'); ok(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: c }), 'push'); return m; };
const stat = (m) => { const q = K.query(m); const b = q.bodies(); return JSON.stringify({ faces: q.faceIds().length, bodies: b.length, closed: b.map(x => x.closed), vol: +(q.massProperties()?.volume ?? NaN).toFixed(4), p: K.validate(m).problems.length }); };
console.log('--- circle on a wall with hostFaceId');
{ const m = await box(new K.Model(), [0,0,0],[20,.3,3]); const q = K.query(m); const f = q.faceIds().find(f => q.face(f).outline.every(v => Math.abs(q.position(v)[1]) < 1e-9));
  const c = ok(await K.draw.circle(m, { center: [8,0,1.5], radius: .4, normal: [0,-1,0], hostFaceId: f }), 'c'); console.log('made', c?.created.faces.length, stat(m)); 
  const e = q.face(c.created.faces[0]); console.log('circle face outline len', e.outline.length, 'edges', e.edgeIds.map(i => q.edge(i).curve), Object.keys(q)); }
console.log('--- unite a loose solid copy: disjoint, overlapping, beside a sheet, onto a wall');
for (const [n, d, sheet] of [['disjoint',[10,0,0],0],['overlap',[2,1,0],0],['touch',[4,0,0],0],['beside sheet',[10,0,0],1]]) {
  const m = await box(new K.Model(), [0,0,0],[4,3,3]); const o = m.clone(); ok(await K.move(o, { matrix: M(...d) }), 'mv'); if (sheet) ok(await K.draw.rectangle(m, { corners: [[0,20,0],[4,20,0],[4,23,0],[0,23,0]] }), 'sheet');
  const before = new Set(K.query(m).faceIds()); const r = ok(await K.unite(m, { other: o }, { exactOnly: true }), n); console.log(n, stat(m), 'kept', K.query(m).faceIds().filter(f => before.has(f)).length, 'of', before.size); }
console.log('--- unite with a sheet as the other operand (a window outline lying on the wall; a loose sheet in space)');
for (const [n, c] of [['on wall', [[1,0,1],[2,0,1],[2,0,2],[1,0,2]]], ['in space', [[1,5,1],[2,5,1],[2,5,2],[1,5,2]]]]) {
  const m = await box(new K.Model(), [0,0,0],[20,.3,3]); const o = new K.Model(); ok(await K.draw.rectangle(o, { corners: c }), 'o'); const r = ok(await K.unite(m, { other: o }, { exactOnly: true }), n); console.log(n, stat(m), JSON.stringify(r?.notices)); }
console.log('--- redraw order: a pushed window (pocket) copied face by face: outline first, then its walls and floor');
{ const m = await box(new K.Model(), [0,0,0],[20,.3,3]); const q = K.query(m); const w = ok(await K.draw.rectangle(m, { corners: [[1,0,1],[2,0,1],[2,0,2],[1,0,2]] }), 'w');
  const b0 = new Set(q.faceIds()); const p = ok(await K.offset(m, { mode: 'push', faceIds: [w.created.faces[0]], distance: -0.1 }), 'pocket'); console.log('pocket', stat(m));
  const pocket = q.faceIds().filter(f => { const o = q.face(f).outline.map(v => q.position(v)); return o.length === 4 && o.every(p => p[0] > .9 && p[0] < 2.1 && p[2] > .9 && p[2] < 2.1); });
  let made = 0; for (const f of pocket) { const pts = q.face(f).outline.map(v => q.position(v)).map(p => [p[0]+3,p[1],p[2]]); const r = ok(await K.draw.line(m, { points: pts, closed: true }), 'face'); made += r?.created.faces.length || 0; }
  console.log('pocket faces', pocket.length, 'made', made, stat(m)); }
console.log('--- a cut that meets another cut, and one at the wall edge (door at the floor)');
{ const m = await box(new K.Model(), [0,0,0],[20,.3,3]); for (const [o,s] of [[[1,-.1,0],[1,.5,2.1]],[[4,-.1,1],[1,.5,1]],[[4.5,-.1,1],[1,.5,1]]]) { const c = await box(new K.Model(), o, s); ok(await K.subtract(m, { other: c }, { exactOnly: true }), 'cut'); console.log(stat(m)); } }
console.log('--- undo reach of a loaded model after 60 redraws');
{ const m0 = await box(new K.Model(), [0,0,0],[200,.3,3]); const { model } = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m0)))) ; for (let k = 0; k < 60; k++) ok(await K.draw.line(model, { points: [[1+2*k,0,1],[2+2*k,0,1],[2+2*k,0,2],[1+2*k,0,2]], closed: true }), 'l'); let u = 0; while (K.undo(model)) u++; console.log('undone', u, stat(model)); }
