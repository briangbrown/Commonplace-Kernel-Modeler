// Does sweep stay exact along an arc that is not horizontal (an arch)? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const say = (label, r) => console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`,
    r.ok ? `created f${r.created.faces.length}` : '', r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : '');
const kindsOf = (m) => { const q = K.query(m); const kinds = {}; for (const f of q.faceIds()) { const rec = q.face(f); const k = rec.flat ? 'flat' : `curved:${rec.surface}`; kinds[k] = (kinds[k] || 0) + 1; } return JSON.stringify(kinds); };
const info = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} problems ${K.validate(m).problems.length} kinds ${kindsOf(m)}`; };

console.log('# A: horizontal quarter arc, radius 5, profile 0.5 x 0.5 square to its start');
let m = new K.Model();
let p = await K.draw.rectangle(m, { corners: [[4.75, 0, 0], [5.25, 0, 0], [5.25, 0, 0.5], [4.75, 0, 0.5]] }); say('profile', p);
let a = await K.draw.arcTwoPoint(m, { start: [5, 0, 0], end: [0, 5, 0], bulge: [3.5355, 3.5355, 0] }); say('arc', a);
let r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds }); say('sweep', r);
console.log('result:', info(m), ' exact quarter ring volume =', (Math.PI * 5 * 2 / 4 * 0.25).toFixed(4));

console.log('\n# B: vertical semicircular arch, radius 2, in the plane y = 0, profile 0.4 x 0.4 in the plane z = 0');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]] }); say('profile', p);
a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 2] }); say('arc', a);
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds }); say('sweep', r);
console.log('result:', info(m), ' exact half ring volume =', (Math.PI * 2 * 0.16).toFixed(4));

console.log('\n# C: the same arch with a dry run first');
m = new K.Model();
p = await K.draw.rectangle(m, { corners: [[-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]] });
a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 2] });
r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds }, { dryRun: true }); say('sweep dry run', r);
console.log('model after dry run:', JSON.stringify(K.query(m).counts()));
