// Absence checks and collaboration primitives on the installed kernel 0.2.0.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const box = async (m, x0, y0, x1, y1, z, h) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1, z) }, height: h });
const res = (r) => r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`;
const info = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(3)}`; };

console.log('# mirror and scale');
let m = new K.Model(); await box(m, 1, 0, 3, 2, 0, 2);
const mirrorX = { elements: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
console.log('  move(mirror):', res(await K.move(m, { matrix: mirrorX })));
{ const q = K.query(m); console.log('  transformEntities(all faces, mirror):', res(await K.transformEntities(m, { entityIds: q.faceIds(), matrix: mirrorX }, { bend: 'fold' })));
  console.log('  transformEntities(all faces, scale 2,1,1):', res(await K.transformEntities(m, { entityIds: q.faceIds(), matrix: { elements: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, { bend: 'fold' })), info(m));
  console.log('  move(uniform scale 2):', res(await K.move(m, { matrix: { elements: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1] } }))); }

console.log('\n# face orientation of a lone flat face (no reverse verb)');
for (const [name, pts] of [['counter-clockwise seen from +Z', rect(0, 0, 4, 3, 0)], ['clockwise seen from +Z', rect(0, 0, 4, 3, 0).reverse()]]) {
    const f = new K.Model(); const r = await K.draw.line(f, { points: pts, closed: true }); const q = K.query(f);
    const n0 = q.face(q.faceIds()[0]).normal;
    await K.draw.line(f, { points: [[4, 1.5, 0], [6, 1.5, 0]] });               // a line out from a boundary edge
    const n1 = q.faceIds().map((id) => q.face(id).normal);
    await K.draw.line(f, { points: [[2, 0, 0], [2, 3, 0]] });                   // a line across the face
    const n2 = q.faceIds().map((id) => q.face(id).normal);
    console.log(`  drawn ${name}: normal ${JSON.stringify(n0)} -> after a line from its edge ${JSON.stringify(n1)} -> after a line across ${JSON.stringify(n2)}`);
}

console.log('\n# exact intersections for inference');
m = new K.Model(); const a = await K.draw.line(m, { points: [[0, 0, 0], [4, 4, 0]] }); const b = await K.draw.line(m, { points: [[0, 4, 5], [4, 0, 5]] });
{ const q = K.query(m); const ids = q.edgeIds(); console.log('  edges after two crossing-in-plan lines at different heights:', ids.length);
  try { console.log('  intersectEdges:', JSON.stringify(q.intersectEdges(ids[0], ids[1]))); } catch (e) { console.log('  intersectEdges threw', e.message.slice(0, 100)); } }
m = new K.Model(); await box(m, 0, 0, 4, 4, 0, 3); const l = await K.draw.line(m, { points: [[2, 2, 5], [2, 2, 8]] });
{ const q = K.query(m); const top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9); const e = q.edgeIds().find((id) => q.edge(id).wire);
  try { console.log('  intersectEdgeFace (edge above the face, not reaching it):', JSON.stringify(q.intersectEdgeFace(e, top))); } catch (err) { console.log('  intersectEdgeFace threw', err.message.slice(0, 100)); }
  console.log('  projectToFace:', JSON.stringify(q.projectToFace(top, [1, 1, 9])), '| classifyPointOnFace:', q.classifyPointOnFace(top, [1, 1, 3]), q.classifyPointOnFace(top, [9, 1, 3]));
  console.log('  faceSurface:', JSON.stringify(q.faceSurface(top))?.slice(0, 160), '| neighborsOfFace:', q.neighborsOfFace(top)?.length, '| vertexRing:', JSON.stringify(q.vertexRing(q.vertexIds()[0]))?.slice(0, 120)); }

console.log('\n# diff and reconcile (three-way merge of two edited copies)');
const base = new K.Model(); await box(base, 0, 0, 4, 4, 0, 3); await box(base, 10, 0, 14, 4, 0, 3);
const baseDoc = K.saveModel(base);
const mine = K.loadModel(JSON.parse(JSON.stringify(baseDoc))).model, yours = K.loadModel(JSON.parse(JSON.stringify(baseDoc))).model;
const topOf = (mm, x) => { const q = K.query(mm); return q.faceIds().find((f) => q.face(f).normal[2] > 0.9 && q.position(q.face(f).outline[0])[0] < x + 5 && q.position(q.face(f).outline[0])[0] >= x - 0.1); };
console.log('  mine pushes box 1 top by 1:', res(await K.offset(mine, { mode: 'push', faceIds: [topOf(mine, 0)], distance: 1 })));
console.log('  yours pushes box 2 top by 2:', res(await K.offset(yours, { mode: 'push', faceIds: [topOf(yours, 10)], distance: 2 })));
const mineDoc = K.saveModel(mine), yoursDoc = K.saveModel(yours);
console.log('  saves carry: version', !!mineDoc.version, '| since', !!mineDoc.since, '| since.edits', JSON.stringify(yoursDoc.since?.edits)?.slice(0, 200));
console.log('  diff(base, mine):', JSON.stringify(K.diff(baseDoc, mineDoc)).slice(0, 260));
let t = performance.now(); let mr = await K.reconcile(baseDoc, mineDoc, yoursDoc);
console.log(`  reconcile (different boxes): ok ${mr.ok}, conflicts ${mr.conflicts.length}, ran ${mr.ran.length} edits, renamed ${Object.keys(mr.renamed).length}, ${(performance.now() - t).toFixed(0)} ms`, mr.ok ? info(mr.model) : '');
// conflicting: both push the same face by different amounts
const mine2 = K.loadModel(JSON.parse(JSON.stringify(baseDoc))).model, yours2 = K.loadModel(JSON.parse(JSON.stringify(baseDoc))).model;
await K.offset(mine2, { mode: 'push', faceIds: [topOf(mine2, 0)], distance: 1 }); await K.offset(yours2, { mode: 'push', faceIds: [topOf(yours2, 0)], distance: 2 });
mr = await K.reconcile(baseDoc, K.saveModel(mine2), K.saveModel(yours2));
console.log(`  reconcile (same face, default rerun): ok ${mr.ok}, conflicts ${mr.conflicts.length}, ran ${mr.ran.length}`, mr.ok ? info(mr.model) : JSON.stringify(mr.conflicts[0])?.slice(0, 200));
mr = await K.reconcile(baseDoc, K.saveModel(mine2), K.saveModel(yours2), { rerun: false });
console.log(`  reconcile (same face, rerun false): ok ${mr.ok}, conflicts ${mr.conflicts.length}, regions ${mr.regions.length}`, mr.ok ? info(mr.model) : JSON.stringify(mr.conflicts[0])?.slice(0, 240));
if (!mr.ok && mr.regions.length) { const again = await K.reconcile(baseDoc, K.saveModel(mine2), K.saveModel(yours2), { rerun: false, picks: mr.regions.map((region) => ({ region, side: 'yours' })) }); console.log(`  reconcile with picks 'yours': ok ${again.ok}, picked ${again.picked.length}`, again.ok ? info(again.model) : ''); }
console.log('  ids: two models made in one session share an id prefix?', K.query(mine).faceIds()[0].split('_')[0], K.query(yours2).faceIds()[0].split('_')[0], '| model.id', base.id);
