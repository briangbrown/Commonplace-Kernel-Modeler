// The internal setter (reachable only through the internal './step-support' entry): does it work, and how does it sit with undo?
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const S = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/step-support.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const m = new K.Model(); await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 2, 2, 0) }, height: 2 });
const q = K.query(m); const top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
const colors = () => JSON.stringify(q.faceIds().map((f) => q.face(f).color || '-'));
const T = K.tessellate(m); T.frame({ curvature: false, faceDebug: false });
const mesh = S.meshOf(m); console.log('meshOf(model).setFaceColor is a', typeof mesh.setFaceColor);
const undoBefore = (() => { let n = 0; const h = new Set(); return n; })();
mesh.setFaceColor(top, '#ff0000'); console.log('after setFaceColor(top):', colors());
const f2 = T.frame({ curvature: false, faceDebug: false }); console.log('next frame re-emits the face:', f2.reemittedFaces.includes(top), '| frame color:', f2.faces.find((x) => x.face.id === top)?.face.color);
console.log('undo right after setting (takes back the cuboid, not the color step):', K.undo(m), q.counts().faceCount, '| redo:', K.redo(m), colors());
const w = await K.draw.rectangle(m, { corners: rect(0.5, 0.5, 1.5, 1.5, 2) }); console.log('split the top:', colors());
K.undo(m); console.log('undo the split:', colors());
console.log('save keeps it:', JSON.stringify(K.saveModel(m)).includes('#ff0000'));
