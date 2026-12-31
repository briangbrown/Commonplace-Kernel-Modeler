// Workarounds 4 (inset corner edges), 1 (walls beside a floor stay open), 5 (corner contact makes no face).
// Runs the installed kernel 0.2.0 in Node. Read-only with respect to the repository.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const say = (label, r) => console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code}: ${r.error.message}`,
    r.ok ? `created f${r.created.faces.length} he${r.created.halfEdges.length} v${r.created.vertices.length} removed f${r.removed.faces.length}` : '', r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : '');
const summary = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} bodies ${JSON.stringify(q.bodies().map((b) => ({ closed: b.closed, faces: b.faceIds?.length })))} problems ${K.validate(m).problems.length}`; };

// ---------- Workaround 4: inset adds corner edges
console.log('\n# W4 inset');
let m = new K.Model(); let q = K.query(m);
let r = await K.draw.rectangle(m, { corners: rect(0, 0, 16, 12, 0) }); say('rectangle', r);
const outer = r.created.faces[0];
r = await K.offset(m, { mode: 'inset', faceIds: [outer], distance: 0.5 }); say('inset 0.5', r);
console.log('after inset:', summary(m), 'value', JSON.stringify(r.value));
const fresh = new Set(r.created.vertices);
const corner = q.edgeIds().filter((id) => { const e = q.edge(id); return fresh.has(e.start) !== fresh.has(e.end); });
console.log('edges joining an old corner to a new one:', corner.length, '| faces now:', q.faceIds().length,
    '| faces with holes:', q.faceIds().filter((f) => q.face(f).holes.length).length);

// ---------- Workaround 1: push the ring while the inner face still fills its hole
console.log('\n# W1 ring beside a floor');
r = await K.erase(m, { entityIds: corner }); say('erase corner edges', r);
console.log('after erase:', summary(m));
const ring = q.faceIds().find((f) => q.face(f).holes.length);
const inner = q.faceIds().find((f) => f !== ring);
console.log('ring', ring, 'holes', q.face(ring).holes.length, '| inner', inner);
const saved = K.saveModel(m);
// A: push with the floor in place
r = await K.offset(m, { mode: 'push', faceIds: [ring], distance: 8 }); say('A push ring 8 (floor present)', r);
console.log('A after push:', summary(m), 'volume', K.query(m).massProperties()?.volume);
let o = await K.draw.rectangle(m, { corners: [[4, 0, 2], [7, 0, 2], [7, 0, 6], [4, 0, 6]] }); say('A draw window outline on outer wall y=0', o);
if (o.ok && o.created.faces.length) { const c = await K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.5 }); say('A window cut -0.5', c); console.log('A after cut:', summary(m)); }
// B: same, floor erased first (what the sample building does)
const lb = K.loadModel(saved, { tolerances: 'keep' }); const mb = lb.model; const qb = K.query(mb);
r = await K.erase(mb, { entityIds: [inner] }); say('B erase inner face', r);
const ringB = qb.faceIds()[0];
r = await K.offset(mb, { mode: 'push', faceIds: [ringB], distance: 8 }); say('B push ring 8 (floor erased)', r);
console.log('B after push:', summary(mb), 'volume', qb.massProperties()?.volume);
o = await K.draw.rectangle(mb, { corners: [[4, 0, 2], [7, 0, 2], [7, 0, 6], [4, 0, 6]] }); say('B draw window outline', o);
if (o.ok && o.created.faces.length) { const c = await K.offset(mb, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.5 }); say('B window cut -0.5', c); console.log('B after cut:', summary(mb), 'volume', qb.massProperties()?.volume); }
// C: floor present, but push with a dry run first, to see whether the dry run tells the host anything
const lc = K.loadModel(saved, { tolerances: 'keep' }); const mc = lc.model;
const ringC = K.query(mc).faceIds().find((f) => K.query(mc).face(f).holes.length);
const dry = await K.offset(mc, { mode: 'push', faceIds: [ringC], distance: 8 }, { dryRun: true });
console.log('C dry run ok', dry.ok, 'notices', JSON.stringify(dry.notices), 'value keys', dry.value && Object.keys(dry.value));

// ---------- Workaround 5: a closed outline that touches a solid at one corner
console.log('\n# W5 corner contact');
const m5 = new K.Model(); const q5 = K.query(m5);
r = await K.draw.cuboid(m5, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 4, 0) }, height: 3 }); say('cuboid', r);
console.log('box:', summary(m5));
r = await K.draw.rectangle(m5, { corners: rect(4, 4, 7, 6, 3) }); say('rectangle touching top corner (4,4,3), coplanar with top', r);
console.log('after:', summary(m5), '| wires', q5.edgeIds().filter((e) => q5.edge(e).wire).length);
const m5b = new K.Model();
await K.draw.cuboid(m5b, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 4, 0) }, height: 3 });
r = await K.draw.line(m5b, { points: [[4, 4, 3], [6, 4, 5], [4, 6, 5]], closed: true }); say('triangle from the corner out into space', r);
console.log('after:', summary(m5b), '| wires', K.query(m5b).edgeIds().filter((e) => K.query(m5b).edge(e).wire).length);
const m5c = new K.Model();
r = await K.draw.rectangle(m5c, { corners: rect(4, 4, 7, 6, 3) }); say('same rectangle in an empty model', r);
// circle touching at a point on an edge? (tangent contact) for comparison
const m5d = new K.Model();
await K.draw.cuboid(m5d, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 4, 0) }, height: 3 });
r = await K.draw.rectangle(m5d, { corners: rect(4, 1, 7, 3, 3) }); say('rectangle sharing part of an edge of the top (x=4, y 1..3)', r);
console.log('after:', summary(m5d));
