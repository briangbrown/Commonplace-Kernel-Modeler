// Probe 1: what a saved kernel model contains, and what stays the same across save, load and clone.
// Run: node probe.mjs
const KP = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/';
const K = await import(KP + 'index.js');
await K.loadKernel();

const FT = 0.3048;
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });

const m = newModel();
const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 3, 0) }, height: 2.5 });
console.log('cuboid ok', r.ok, 'faces', r.created.faces.length);

const s1 = K.saveModel(m);
const s2 = K.saveModel(m);
console.log('\n== top-level keys', Object.keys(s1));
console.log('format', s1.format, '| formatVersion', s1.formatVersion, '| MESH_FORMAT_VERSION', K.MESH_FORMAT_VERSION);
console.log('tolerances', JSON.stringify(s1.tolerances));
console.log('version stamps of two saves of one model:', s1.version, s2.version);
console.log('mesh keys', Object.keys(s1.mesh), 'counts', s1.mesh.vertices.length, s1.mesh.halfEdges.length, s1.mesh.faces.length);
console.log('\n== one vertex record\n', JSON.stringify(s1.mesh.vertices[0]));
console.log('== one half-edge record\n', JSON.stringify(s1.mesh.halfEdges[0]));
console.log('== one face record\n', JSON.stringify(s1.mesh.faces[0]));

const j1 = JSON.stringify(s1), j2 = JSON.stringify(s2);
console.log('\n== two saves byte-identical?', j1 === j2, '| lengths', j1.length, j2.length);
const strip = (d) => { const { version, ...rest } = d; return JSON.stringify(rest); };
console.log('identical once the version stamp is removed?', strip(s1) === strip(s2));

// ids across save and load
const L = K.loadModel(JSON.parse(j1), { tolerances: 'keep' });
console.log('\n== load ok', L.ok);
const q0 = K.query(m), q1 = K.query(L.model);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
console.log('face ids kept and in order', same(q0.faceIds(), q1.faceIds()), '| edge ids', same(q0.edgeIds(), q1.edgeIds()));
console.log('sample ids', q0.faceIds().slice(0, 3), q0.edgeIds().slice(0, 2), 'model ids', m.id, L.model.id);
const s3 = K.saveModel(L.model);
console.log('save(load(doc)) keys', Object.keys(s3), '| has since', 'since' in s3, s3.since ? JSON.stringify(s3.since).slice(0, 200) : '');
console.log('save(load(doc)).mesh identical to doc.mesh', JSON.stringify(s3.mesh) === JSON.stringify(s1.mesh));

// ids across clone
const c = m.clone();
console.log('\n== clone keeps face ids', same(q0.faceIds(), K.query(c).faceIds()), '| clone model id differs', c.id !== m.id);
const sc = K.saveModel(c);
console.log('clone save keys', Object.keys(sc), '| mesh identical', JSON.stringify(sc.mesh) === JSON.stringify(s1.mesh));

// what a save carries after an edit on a loaded model
const e1 = await K.draw.line(L.model, { points: [[1, 0, 2.5], [1, 3, 2.5]] });
const s4 = K.saveModel(L.model);
console.log('\n== after one edit on the loaded model: keys', Object.keys(s4));
console.log('since.version === first save version', s4.since?.version === s1.version);
console.log('since keys', s4.since && Object.keys(s4.since), '| since bytes', s4.since ? JSON.stringify(s4.since).length : 0, 'of', JSON.stringify(s4).length);
console.log('since.edits', JSON.stringify(s4.since?.edits));
console.log('since.became.faces (first 2)', JSON.stringify(s4.since?.became?.faces?.slice(0, 2)));

// new ids drawn in this session vs loaded ids
console.log('\n== ids made by the edit', e1.created.faces, e1.created.vertices?.slice(0, 2));

// does a face record carry a color? (no public verb sets one)
console.log('\n== q.face keys', Object.keys(q0.face(q0.faceIds()[0])));
console.log('public names that mention color/paint/tag:', Object.keys(K).filter((k) => /color|paint|tag|material/i.test(k)));
console.log('draw members', Object.keys(K.draw));
console.log('all public names', Object.keys(K).join(' '));
