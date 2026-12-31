// D011 probe H2: what the unused surface records left by an erased face hold. Run: node erased2.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const m0 = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
must(await K.draw.cuboid(m0, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 }), 'box');
const s0 = K.saveModel(m0);
const m = must(K.loadModel({ format: s0.format, formatVersion: s0.formatVersion, mesh: JSON.parse(JSON.stringify(s0.mesh)) }, { tolerances: 'keep' }), 'load').model;
const c0 = new Set(Object.keys(K.saveModel(m).mesh.carriers));
const e0 = new Set(K.query(m).edgeIds()), f0 = new Set(K.query(m).faceIds());
must(await K.draw.line(m, { points: [[20.25, 20.5, 13.6875], [21.25, 20.5, 13.6875], [21.25, 21.5, 13.6875], [20.25, 21.5, 13.6875]], closed: true }), 'rect');
must(await K.erase(m, { entityIds: K.query(m).faceIds().filter((f) => !f0.has(f)) }), 'erase face');
const loose = K.query(m).edgeIds().filter((e) => !e0.has(e));
if (loose.length) must(await K.erase(m, { entityIds: loose }), 'erase edges');
const end = K.saveModel(m).mesh;
const added = Object.entries(end.carriers).filter(([k]) => !c0.has(k));
const used = new Set([...Object.values(end.carrierOfFace || {}), ...Object.values(end.carrierOfHalfEdge || {})].flat().map(String));
console.log(JSON.stringify({
    carriersIsArray: Array.isArray(end.carriers),
    added: added.map(([k, v]) => ({ key: k, used: used.has(String(k)) || used.has(String(v?.id)), text: JSON.stringify(v).slice(0, 260) })),
    faces: K.query(m).faceIds().length, edges: K.query(m).edgeIds().length,
}, null, 1));
