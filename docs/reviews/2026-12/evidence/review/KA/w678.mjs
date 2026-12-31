// Workarounds 6 (no copy between models), 7 (no face color verb), 8 (clone/load histories are separate).
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const box = async (m, x0, y0, x1, y1, z, h) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1, z) }, height: h });
const say = (label, r) => console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`, r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : '');
const info = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(3)}`; };

console.log('# W6: copying geometry between models');
// (a) unite with a solid that does not touch: does it bring the other solid in as a copy?
let a = new K.Model(), b = new K.Model();
await box(a, 0, 0, 2, 2, 0, 2); await box(b, 5, 0, 7, 2, 0, 2);
let r = await K.unite(a, { other: b }); say('unite of two solids that do not touch', r);
console.log('  a after:', info(a), '| b after (must be unchanged):', info(b), '| value', JSON.stringify(r.value));
// (b) unite when the receiving model is empty
a = new K.Model(); r = await K.unite(a, { other: b }); say('unite into an EMPTY model', r); console.log('  a after:', info(a));
// (c) unite with an open sheet in the other model
a = new K.Model(); await box(a, 0, 0, 2, 2, 0, 2);
const s = new K.Model(); await K.draw.rectangle(s, { corners: rect(5, 0, 7, 2, 0) });
r = await K.unite(a, { other: s }); say('unite with an OPEN SHEET as the other', r); console.log('  a after:', info(a));
// (d) unite when the receiving model has an open sheet
a = new K.Model(); await K.draw.rectangle(a, { corners: rect(0, 0, 2, 2, 0) });
r = await K.unite(a, { other: b }); say('unite into a model that holds an OPEN SHEET', r); console.log('  a after:', info(a));
// (e) wires in the other
const w = new K.Model(); await K.draw.line(w, { points: [[9, 0, 0], [9, 3, 0]] });
a = new K.Model(); await box(a, 0, 0, 2, 2, 0, 2);
r = await K.unite(a, { other: w }); say('unite with a model that holds only a WIRE', r); console.log('  a after:', info(a));
// (f) ids after a unite of disjoint solids: are the other model's face ids kept?
a = new K.Model(); await box(a, 0, 0, 2, 2, 0, 2);
const bIds = new Set(K.query(b).faceIds());
r = await K.unite(a, { other: b });
console.log('  ids of b kept in a after unite:', K.query(a).faceIds().filter((f) => bIds.has(f)).length, 'of', bIds.size,
    '| became.faces kinds:', JSON.stringify(Object.entries((r.became?.faces || []).reduce((o, x) => { o[x.kind] = (o[x.kind] || 0) + 1; return o; }, {}))),
    '| fromOther present on', (r.became?.faces || []).filter((x) => x.fromOther?.length).length, 'lines');
// (g) clone keeps ids; save/load keeps ids
const c = b.clone(); console.log('  clone keeps ids:', K.query(c).faceIds().every((f) => bIds.has(f)), '| clone id differs:', c.id !== b.id);

console.log('\n# W7: face color');
a = new K.Model(); const made = await box(a, 0, 0, 2, 2, 0, 2);
const f0 = K.query(a).faceIds()[0];
console.log('face record keys:', Object.keys(K.query(a).face(f0)).join(','), '| color:', K.query(a).face(f0).color, '| tags:', K.query(a).face(f0).tags);
const doc = K.saveModel(a);
console.log('saved document top keys:', Object.keys(doc).join(','), '| mesh keys:', Object.keys(doc.mesh).join(','), '| a face record keys:', Object.keys(doc.mesh.faces[0]).join(','));
// Inject a color into the saved document: does loadModel keep it, and does the kernel carry it through an edit?
const doc2 = JSON.parse(JSON.stringify(doc));
for (const key of ['color', 'attributes']) doc2.mesh.faces[0][key] = key === 'color' ? '#c96f4a' : { color: '#c96f4a' };
const l = K.loadModel(doc2, { tolerances: 'keep' });
console.log('load of a document with an injected face color:', l.ok ? 'ok' : `refused ${l.error?.code}: ${l.error?.message}`);
if (l.ok) {
    const q = K.query(l.model); const fid = doc2.mesh.faces[0].id;
    console.log('  color read back through query:', q.face(fid)?.color, '| frame face attribute:', K.tessellate(l.model).frame({ curvature: false, faceDebug: false }).faces.find((x) => x.face.id === fid)?.face.color);
    const again = K.saveModel(l.model); console.log('  saved again keeps it:', JSON.stringify(again.mesh.faces.find((x) => x.id === fid)).includes('c96f4a'));
    // draw a line across the colored face: do both pieces keep the color?
    const fr = q.face(fid); const P = fr.outline.map((v) => q.position(v));
    const mid = (p, r2) => p.map((x, i) => (x + r2[i]) / 2);
    const cut = await K.draw.line(l.model, { points: [mid(P[0], P[1]), mid(P[2], P[3])] }); say('  line across the colored face', cut);
    console.log('  became.faces:', JSON.stringify(cut.became?.faces), '| colors now:', JSON.stringify(q.faceIds().map((f) => q.face(f).color).filter(Boolean)));
}

console.log('\n# W8: histories of clones and loaded models');
const h = new K.MeshHistory({ maxStackSize: 400 });
const root = new K.Model({ history: h }), other = new K.Model({ history: h });
await box(root, 0, 0, 1, 1, 0, 1); await box(other, 3, 0, 4, 1, 0, 1);
console.log('shared history: undoCount', h.undoCount?.(), '| canUndo', h.canUndo?.());
console.log('  undo(root) takes back the newest step, which was on OTHER:', K.undo(root), '| root faces', K.query(root).counts().faceCount, '| other faces', K.query(other).counts().faceCount);
K.redo(root);
const cl = root.clone();
await K.draw.line(cl, { points: [[0, 0, 5], [1, 0, 5]] });
console.log('after an edit on a clone of root: shared history undoCount', h.undoCount?.(), '(unchanged means the clone has its own history)');
console.log('  undo(clone):', K.undo(cl), '| undo(clone) again (is the cloned history empty?):', K.undo(cl), '| clone faces still', K.query(cl).counts().faceCount);
const ld = K.loadModel(K.saveModel(root)).model;
console.log('  loaded model: undo with no edits:', K.undo(ld));
// default stack size on a clone: make 60 edits, count undos
const cl2 = root.clone();
for (let i = 0; i < 60; i++) await K.draw.line(cl2, { points: [[i, 10, 0], [i + 0.5, 10, 0]] });
let n = 0; while (K.undo(cl2)) n++;
console.log('  60 edits on a clone of a model whose history keeps 400: undos available =', n);
const big = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
for (let i = 0; i < 60; i++) await K.draw.line(big, { points: [[i, 10, 0], [i + 0.5, 10, 0]] });
n = 0; while (K.undo(big)) n++; console.log('  60 edits on a model with maxStackSize 400: undos available =', n);
const dflt = new K.Model();
for (let i = 0; i < 60; i++) await K.draw.line(dflt, { points: [[i, 10, 0], [i + 0.5, 10, 0]] });
n = 0; while (K.undo(dflt)) n++; console.log('  60 edits on a default model: undos available =', n);
console.log('MeshHistory members:', Object.getOwnPropertyNames(K.MeshHistory.prototype).join(' '));
// groupTop: can several kernel steps be made one undo step?
const g = new K.Model(); const gh = new K.MeshHistory(); const g2 = new K.Model({ history: gh });
await box(g2, 0, 0, 1, 1, 0, 1); await K.draw.line(g2, { points: [[5, 5, 0], [6, 5, 0]] }); await K.draw.line(g2, { points: [[5, 6, 0], [6, 6, 0]] });
try { const res = gh.groupTop(2, 'Two lines'); console.log('groupTop(2):', JSON.stringify(res), '| undoCount now', gh.undoCount(), '| recentSteps', JSON.stringify(gh.recentSteps?.(5))); K.undo(g2); console.log('  after one undo: edges', K.query(g2).counts().edgeCount, '(12 means both lines went in one step)'); } catch (e) { console.log('groupTop threw', e.message); }
