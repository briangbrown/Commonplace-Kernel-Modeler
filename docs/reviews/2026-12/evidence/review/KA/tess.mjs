// Tessellation: what a frame holds, incremental re-emission, chord tolerance, and what crosses a thread boundary.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const box = async (m, x0, y0, x1, y1, z, h) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1, z) }, height: h });
const opts = { curvature: false, faceDebug: false };

const m = new K.Model();
for (let i = 0; i < 100; i++) await box(m, i * 3, 0, i * 3 + 2, 2, 0, 2);          // 100 separate boxes: 600 faces
const T = K.tessellate(m);
console.log('tessellate(model) returns the same object each call:', K.tessellate(m) === T, '| members:', Object.getOwnPropertyNames(Object.getPrototypeOf(T)).filter((n) => n !== 'constructor').join(' ') || Object.keys(T).join(' '));
let t = performance.now(); const f1 = T.frame(opts); const first = performance.now() - t;
console.log(`first frame: ${f1.faces.length} faces, ${f1.edges.length} edges, reemittedFaces ${f1.reemittedFaces}, reemittedEdges ${f1.reemittedEdges}, spliced ${f1.spliced ? 'yes' : 'no'}, ${first.toFixed(1)} ms`);
t = performance.now(); const f2 = T.frame(opts); console.log(`second frame, no edit: reemittedFaces ${f2.reemittedFaces}, reemittedEdges ${f2.reemittedEdges}, same face records ${f2.faces[0] === f1.faces[0]}, same frame object ${f2 === f1}, ${(performance.now() - t).toFixed(2)} ms`);
const q = K.query(m);
const top = q.faceIds().find((f) => { const r = q.face(f); return r.normal[2] > 0.9 && q.position(r.outline[0])[0] < 2.5; });
await K.offset(m, { mode: 'push', faceIds: [top], distance: 1 });
t = performance.now(); const f3 = T.frame(opts); const third = performance.now() - t;
const reused = f3.faces.filter((x) => f1.faces.includes(x)).length;
console.log(`frame after pushing one face: ${f3.faces.length} faces, reemittedFaces ${f3.reemittedFaces}, reemittedEdges ${f3.reemittedEdges}, records reused from the first frame ${reused}, spliced ${f3.spliced ? JSON.stringify({ from: f3.spliced.from === f2 || f3.spliced.from === f1, edges: f3.spliced.edges.length, faces: f3.spliced.faces.length }) : 'no'}, ${third.toFixed(2)} ms`);
const one = f3.faces[0];
console.log('a face record:', JSON.stringify({ face: one.face, triangleVertexCount: one.triangleVertexCount, positions: one.positions.constructor.name + '(' + one.positions.length + ')', normals: one.normals.constructor.name, cornerSlots: one.cornerSlots.constructor.name, cornerIds: one.cornerIds.length, keys: Object.keys(one) }));
const e = f3.edges[0];
console.log('an edge record:', JSON.stringify({ id: e.id, startId: e.startId, endId: e.endId, soft: e.soft, curved: e.curved, crease: e.crease, points: e.points.constructor.name + '(' + e.points.length + ')' }), '| frozen:', Object.isFrozen(one), Object.isFrozen(e));
// a fresh tessellation object for the same model? (no public constructor: tessellate(model) is the only way)
// Option changes: does changing an option re-emit everything?
t = performance.now(); const f4 = T.frame({ curvature: false, faceDebug: false, linear: 1e-3 }); console.log(`frame with linear 1e-3: reemittedFaces ${f4.reemittedFaces}, ${(performance.now() - t).toFixed(1)} ms`);

console.log('\n# chord tolerance on a circle');
for (const linear of [undefined, 1e-6, 1e-5, 1e-4, 1e-3]) {
    const c = new K.Model(); const r = await K.draw.circle(c, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] });
    const fr = K.tessellate(c).frame(linear === undefined ? opts : { ...opts, linear });
    const pts = fr.edges.reduce((s, x) => s + x.points.length / 3, 0), tris = fr.faces.reduce((s, x) => s + x.triangleVertexCount / 3, 0);
    console.log(`  linear ${linear}: ${fr.edges.length} edge polylines, ${pts} points, ${tris} triangles | q.edgePolyline default ${K.query(c).edgePolyline(K.query(c).edgeIds()[0])?.length / 1} numbers, maxDeviation 0.05 -> ${K.query(c).edgePolyline(K.query(c).edgeIds()[0], 0.05)?.length}`);
}
{ const c = new K.Model(); await K.draw.circle(c, { center: [0, 0, 0], radius: 100, normal: [0, 0, 1] }); const fr = K.tessellate(c).frame(opts); console.log('  radius 100, default:', fr.edges.reduce((s, x) => s + x.points.length / 3, 0), 'points');
  const d = new K.Model(); await K.draw.circle(d, { center: [0, 0, 0], radius: 0.01, normal: [0, 0, 1] }); const fd = K.tessellate(d).frame(opts); console.log('  radius 0.01, default:', fd.edges.reduce((s, x) => s + x.points.length / 3, 0), 'points'); }

console.log('\n# threads: is a Model or a frame cloneable?');
try { structuredClone(m); console.log('  structuredClone(model): no error (but what comes out?)', Object.keys(structuredClone(m)), structuredClone(m) instanceof K.Model); } catch (err) { console.log('  structuredClone(model) throws:', err.message.slice(0, 120)); }
try { const c = structuredClone(m); K.query(c).counts(); console.log('  query(structuredClone(model)) works'); } catch (err) { console.log('  query(structuredClone(model)) throws:', err.message.slice(0, 160)); }
try { const c = structuredClone(f3.faces[0]); console.log('  structuredClone(face record): ok, positions', c.positions.constructor.name, c.positions.length); } catch (err) { console.log('  structuredClone(face record) throws:', err.message.slice(0, 120)); }
try { t = performance.now(); const c = structuredClone({ faces: f3.faces, edges: f3.edges }); console.log(`  structuredClone(whole frame, 600+ faces): ok in ${(performance.now() - t).toFixed(1)} ms`); } catch (err) { console.log('  structuredClone(frame) throws:', err.message.slice(0, 120)); }
t = performance.now(); const doc = K.saveModel(m); const tSave = performance.now() - t; t = performance.now(); const json = JSON.stringify(doc); const tJson = performance.now() - t;
t = performance.now(); const back = K.loadModel(JSON.parse(json), { tolerances: 'keep' }); const tLoad = performance.now() - t;
console.log(`  saveModel ${tSave.toFixed(1)} ms, JSON.stringify ${tJson.toFixed(1)} ms (${(json.length / 1024).toFixed(0)} KiB for ${q.counts().faceCount} faces = ${(json.length / q.counts().faceCount).toFixed(0)} bytes/face), JSON.parse+loadModel ${tLoad.toFixed(1)} ms, ok ${back.ok}`);
t = performance.now(); const cl = m.clone(); console.log(`  model.clone(): ${(performance.now() - t).toFixed(1)} ms`);
t = performance.now(); const v = K.validate(m); console.log(`  validate: ${(performance.now() - t).toFixed(1)} ms, problems ${v.problems.length}`);
t = performance.now(); for (let i = 0; i < 100; i++) q.pickFace([150, 1, 50], [0, 0, -1]); console.log(`  pickFace on ${q.counts().faceCount} faces: ${((performance.now() - t) / 100).toFixed(3)} ms each`);
t = performance.now(); for (let i = 0; i < 100; i++) q.pickEdge([150, 0.01, 50], [0, 0, -1], 0.1); console.log(`  pickEdge on ${q.counts().edgeCount} edges: ${((performance.now() - t) / 100).toFixed(3)} ms each`);
t = performance.now(); const mp = q.massProperties(); console.log(`  massProperties: ${(performance.now() - t).toFixed(1)} ms, keys ${Object.keys(mp || {}).join(',')}`);
