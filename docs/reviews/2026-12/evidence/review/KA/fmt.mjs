// What a saved model document says about its format. Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const m = new K.Model();
await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 });
const d = K.saveModel(m);
console.log('format', JSON.stringify(d.format), 'formatVersion', JSON.stringify(d.formatVersion), 'version', JSON.stringify(d.version), 'tolerances', JSON.stringify(d.tolerances));
console.log('since keys', d.since ? Object.keys(d.since) : 'none', '| bytes', JSON.stringify(d).length, 'for', K.query(m).counts().faceCount, 'faces');
const loaded = K.loadModel(JSON.parse(JSON.stringify(d)));
console.log('load ok', loaded.ok, '| not a doc ->', JSON.stringify(K.loadModel({ hello: 1 }).error), '| newer ->', JSON.stringify(K.loadModel({ ...d, formatVersion: '2099-01-01' }).error));
const m2 = loaded.model; await K.offset(m2, { mode: 'push', faceIds: [K.query(m2).faceIds()[0]], distance: 0.5 });
const d2 = K.saveModel(m2);
console.log('after one edit on the loaded model: version', JSON.stringify(d2.version), '| since keys', d2.since ? Object.keys(d2.since) : 'none', '| since.version', JSON.stringify(d2.since?.version), '| edits', JSON.stringify(d2.since?.edits)?.slice(0, 160));
