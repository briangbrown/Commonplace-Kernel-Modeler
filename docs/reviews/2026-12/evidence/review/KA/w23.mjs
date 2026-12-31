// Workarounds 2 (sweep moves the profile) and 3 (sweep refuses closed paths); plus curved-path sweep and orientation 'keep'.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const say = (label, r) => console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`,
    r.ok ? `created f${r.created.faces.length}` : '', r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : '');
const b = (m) => { const q = K.query(m); const bb = q.bounds(); return JSON.stringify(bb, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v); };
const info = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} problems ${K.validate(m).problems.length} bounds ${b(m)}`; };

console.log('\n# W2: profile drawn with a corner on the path start');
// Profile: 1 x 2 rectangle in the plane y = 0, its corner (0,0,0) on the path start. Mean of corners = (0.5, 0, 1).
let m = new K.Model();
let p = await K.draw.rectangle(m, { corners: [[0, 0, 0], [1, 0, 0], [1, 0, 2], [0, 0, 2]] }); say('profile', p);
let l = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0]] }); say('path', l);
let r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: l.value.halfEdgeIds }); say('sweep', r);
console.log('result:', info(m));
console.log('expected if the profile stayed where drawn: x 0..1, z 0..2. If centered on the path: x -0.5..0.5, z -1..1.');

console.log('\n# W2b: profile away from the path');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[5, 0, 3], [6, 0, 3], [6, 0, 5], [5, 0, 5]] });
l = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0]] });
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: l.value.halfEdgeIds }); say('sweep', r);
console.log('result:', info(m));

console.log('\n# W3: closed path');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]] });
// A closed flat loop of lines makes a face; erase the face so the loop is free wire.
const loop = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [10, 10, 0], [10, 0, 0]], closed: true }); say('closed loop', loop);
console.log('loop made faces:', loop.created.faces.length);
let dry = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: loop.value.halfEdgeIds }, { dryRun: true }); say('sweep along loop that bounds a face (dry run)', dry);
if (loop.created.faces.length) { const e = await K.erase(m, { entityIds: loop.created.faces }); say('erase loop face', e); }
const q = K.query(m);
const wires = q.edgeIds().filter((e) => q.edge(e).wire);
console.log('wire edges:', wires.length);
console.log('canRun:', JSON.stringify(K.canRun(m, 'sweep', { profileFaceId: p.created.faces[0], pathEdgeIds: wires })));
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: wires }); say('sweep along closed wire loop', r);
console.log('refusalCodes(sweep):', JSON.stringify(K.refusalCodes('sweep')));

console.log('\n# Unused today: an L path with a sharp corner (miter) in one call');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]] });
l = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [10, 10, 0]] });
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: l.value.halfEdgeIds }); say('sweep L', r);
console.log('result:', info(m));

console.log('\n# Unused today: a path with an arc (Plumbline refuses curved paths itself)');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.25, 0, 0], [0.25, 0, 0], [0.25, 0, 0.5], [-0.25, 0, 0.5]] });
l = await K.draw.line(m, { points: [[0, 0, 0], [0, 5, 0]] });
const a = await K.draw.arcTwoPoint(m, { start: [0, 5, 0], end: [5, 10, 0], bulge: [1.4645, 8.5355, 0] }); say('arc', a);
const ids = [...l.value.halfEdgeIds, ...(a.value?.halfEdgeIds || a.created.halfEdges)];
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: ids }); say('sweep line+arc', r);
console.log('result:', info(m));
const qq = K.query(m); const kinds = {}; for (const f of qq.faceIds()) { const k = qq.face(f).kind || (qq.face(f).flat ? 'flat' : 'curved'); kinds[k] = (kinds[k] || 0) + 1; }
console.log('face kinds:', JSON.stringify(kinds), 'sample face record keys:', Object.keys(qq.face(qq.faceIds()[0])).join(','));

console.log('\n# orientation keep');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]] });
l = await K.draw.line(m, { points: [[0, 0, 0], [0, 10, 0], [10, 10, 0]] });
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: l.value.halfEdgeIds }, { orientation: 'keep' }); say("sweep L orientation 'keep'", r);
if (r.ok) console.log('result:', info(m));
