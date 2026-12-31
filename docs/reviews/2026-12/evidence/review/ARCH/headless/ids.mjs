// B3: how kernel ids behave across models, clones and saved files (identity is what selection, colors, undo and tools key on).
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (m, x) => K.draw.rectangle(m, { corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] });
const a = new K.Model(), b = new K.Model();
const ra = await rect(a, 0), rb = await rect(b, 0);
console.log('model ids:', a.id, b.id);
console.log('first face id in two new models:', ra.created.faces, rb.created.faces);
const c = a.clone();
console.log('clone model id:', c.id, '| clone keeps face ids:', JSON.stringify(K.query(c).faceIds()) === JSON.stringify(K.query(a).faceIds()));
const na = await rect(a, 5), nc = await rect(c, 9);
console.log('new face made in the original after cloning:', na.created.faces, '| new face made in the clone:', nc.created.faces, '| SAME ID for different geometry:', na.created.faces[0] === nc.created.faces[0]);
const saved = K.saveModel(a);
const l1 = K.loadModel(JSON.parse(JSON.stringify(saved))), l2 = K.loadModel(JSON.parse(JSON.stringify(saved)));
console.log('loaded twice: model ids', l1.model.id, l2.model.id, '| face ids kept:', JSON.stringify(K.query(l1.model).faceIds()) === JSON.stringify(K.query(a).faceIds()));
const nl = await rect(l1.model, 20), na2 = await rect(a, 30);
console.log('new face in loaded copy:', nl.created.faces, '| next new face in the live model:', na2.created.faces);
// history: default depth of new, cloned and loaded models; undo() return value when outrun
const hist = async (m, label) => { let n = 0; for (let i = 0; i < 60; i++) await K.draw.line(m, { points: [[i, 50, 0], [i, 51, 0]] }); while (K.undo(m)) n++; console.log(`${label}: 60 steps committed, ${n} could be undone; the next undo() returns`, K.undo(m)); };
await hist(new K.Model(), 'new Model()');
await hist(new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) }), 'new Model({ history: MeshHistory(400) })  [app newModel()]');
await hist(new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) }).clone(), 'clone() of an app newModel()');
await hist(K.loadModel(JSON.parse(JSON.stringify(saved))).model, 'loadModel()');
// one history shared by two models (the kernel's own answer to a document of several models)
const h = new K.MeshHistory({ maxStackSize: 100 }), m1 = new K.Model({ history: h }), m2 = new K.Model({ history: h });
await rect(m1, 0); await rect(m2, 0); await rect(m1, 3);
const cnt = () => `${K.query(m1).counts().faceCount}/${K.query(m2).counts().faceCount}`;
const seq = [cnt()]; K.undo(m2); seq.push(cnt()); K.undo(m1); seq.push(cnt()); K.undo(m1); seq.push(cnt());
console.log('shared history, faces m1/m2 after each undo (whichever model is named, the newest step goes):', seq.join(' -> '));
console.log('saved file keys:', Object.keys(saved), '| format', saved.format, saved.version, '| MESH_FORMAT_VERSION', K.MESH_FORMAT_VERSION);
