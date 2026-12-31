// Capability smoke tests on the installed kernel 0.2.0: verbs Plumbline does not use, dry runs, canRun, refusal helpers.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const t0 = performance.now(); await K.loadKernel(); console.log('loadKernel ms', (performance.now() - t0).toFixed(0));
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const box = async (m, x0, y0, x1, y1, z, h) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1, z) }, height: h });
const say = (label, r) => { console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`, r.ok ? `value ${JSON.stringify(r.value)?.slice(0, 160)}` : '', r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : ''); return r; };
const info = (m) => { const q = K.query(m); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} area ${q.massProperties()?.area?.toFixed(3)} problems ${K.validate(m).problems.length}`; };
const kinds = (m) => { const q = K.query(m), o = {}; for (const f of q.faceIds()) { const k = q.face(f).surface; o[k] = (o[k] || 0) + 1; } return JSON.stringify(o); };

console.log('\n# dry runs on verbs other than offset');
let m = new K.Model(); await box(m, 0, 0, 4, 4, 0, 3);
const before = JSON.stringify(K.query(m).counts());
for (const [name, run] of [
    ['draw.line', () => K.draw.line(m, { points: [[1, 1, 3], [3, 3, 3]] }, { dryRun: true })],
    ['draw.rectangle', () => K.draw.rectangle(m, { corners: rect(1, 1, 2, 2, 3) }, { dryRun: true })],
    ['draw.circle', () => K.draw.circle(m, { center: [2, 2, 3], radius: 1, normal: [0, 0, 1] }, { dryRun: true })],
    ['erase', () => K.erase(m, { entityIds: [K.query(m).faceIds()[0]] }, { dryRun: true })],
    ['transformEntities', () => K.transformEntities(m, { entityIds: [K.query(m).faceIds()[0]], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }, { bend: 'fold', dryRun: true })],
    ['move', () => K.move(m, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] } }, { dryRun: true })],
    ['fillet edge', () => { const q = K.query(m); const e = q.edgeIds().find((id) => { const p = q.position(q.edge(id).start), r = q.position(q.edge(id).end); return p[2] === 3 && r[2] === 3; }); return K.fillet(m, { kind: 'edge', edgeId: e, radius: 0.5 }, { dryRun: true }); }],
]) {
    const t = performance.now(); const r = await run();
    console.log(`  ${name}: ${r.ok ? 'ok' : 'REFUSED ' + r.error.code + ': ' + r.error.message} | has frame ${!!r.value?.frame} (${r.value?.frame?.faces?.length ?? '-'} faces) | created f${r.created?.faces?.length} | ${(performance.now() - t).toFixed(1)} ms | model unchanged ${JSON.stringify(K.query(m).counts()) === before}`);
}
{ const o = new K.Model(); await box(o, 2, 2, 6, 6, 1, 3); const t = performance.now(); const r = await K.subtract(m, { other: o }, { dryRun: true }); console.log(`  subtract: ${r.ok ? 'ok' : r.error.code} | frame faces ${r.value?.frame?.faces?.length} | value ${JSON.stringify(r.value?.value)} | ${(performance.now() - t).toFixed(1)} ms | unchanged ${JSON.stringify(K.query(m).counts()) === before}`); }

console.log('\n# canRun, refusalCodes, refusalKind');
console.log('  canRun offset push (no distance yet):', JSON.stringify(await K.canRun(m, 'offset', { mode: 'push', faceIds: [K.query(m).faceIds()[0]] })));
console.log('  canRun offset push on a missing face:', JSON.stringify(await K.canRun(m, 'offset', { mode: 'push', faceIds: ['nope'] })));
console.log('  canRun inset on a curved face / fillet without radius:', JSON.stringify(await K.canRun(m, 'fillet', { kind: 'edge', edgeId: K.query(m).edgeIds()[0] })));
console.log('  refusalCodes(offset):', K.refusalCodes('offset').length, 'codes:', K.refusalCodes('offset').join(' '));
for (const v of ['line', 'rectangle', 'circle', 'erase', 'unite', 'subtract', 'intersect', 'move', 'transformEntities', 'revolve', 'loft', 'fillet', 'patch', 'fold', 'develop', 'skin', 'imprint', 'merge']) { let n; try { n = K.refusalCodes(v).length; } catch (e) { n = 'throws ' + e.message.slice(0, 60); } console.log(`  refusalCodes('${v}'): ${n}`); }
console.log('  REFUSAL_KINDS:', JSON.stringify(K.REFUSAL_KINDS), '| TRANSFORM_REFUSAL_CODES:', JSON.stringify(K.TRANSFORM_REFUSAL_CODES));
const bad = await K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds()[0]], distance: NaN }); console.log('  NaN distance ->', bad.ok, bad.error?.code, '|', bad.error?.message);
const bad2 = await K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds()[0]], distance: 1, sides: 'follow' }); console.log('  option given among the operands ->', bad2.ok, bad2.error?.code, '|', bad2.error?.message?.slice(0, 160));

console.log('\n# revolve');
m = new K.Model();
let p = await K.draw.line(m, { points: [[1, 0, 0], [2, 0, 0], [2, 0, 3], [1.5, 0, 3.5], [1, 0, 3]], closed: true });
say('  revolve face 360', await K.revolve(m, { profile: { kind: 'face', faceId: p.created.faces[0] }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }));
console.log('  ', info(m), 'surfaces', kinds(m));
m = new K.Model();
const arc = await K.draw.arcTwoPoint(m, { start: [3, 0, 0], end: [0, 0, 3], bulge: [2.1213, 0, 2.1213] });
say('  revolve wire (quarter arc -> dome) 360', await K.revolve(m, { profile: { kind: 'wire', edgeIds: arc.value?.edgeIds ?? arc.value?.halfEdgeIds }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }));
console.log('  ', info(m), 'surfaces', kinds(m), '| arc value keys', Object.keys(arc.value || {}).join(','));

console.log('\n# loft');
m = new K.Model();
const lo = await K.draw.rectangle(m, { corners: rect(0, 0, 4, 4, 0) }); const hi = await K.draw.rectangle(m, { corners: rect(1, 1, 3, 3, 5) });
say('  loft square -> smaller square', await K.loft(m, { sourceFaceId: lo.created.faces[0], targetFaceIds: [hi.created.faces[0]] }));
console.log('  ', info(m), 'surfaces', kinds(m));

console.log('\n# fillet');
m = new K.Model(); await box(m, 0, 0, 4, 4, 0, 3);
{ const q = K.query(m); const tops = q.edgeIds().filter((id) => q.position(q.edge(id).start)[2] === 3 && q.position(q.edge(id).end)[2] === 3);
  say('  fillet top edge r 0.5', await K.fillet(m, { kind: 'edge', edgeId: tops[0], radius: 0.5 })); console.log('  ', info(m), 'surfaces', kinds(m));
  const q2 = K.query(m); const next = q2.edgeIds().filter((id) => q2.edge(id).curve === 'line' && q2.position(q2.edge(id).start)[2] === 3 && q2.position(q2.edge(id).end)[2] === 3);
  say('  fillet a second top edge meeting the first', await K.fillet(m, { kind: 'edge', edgeId: next[0], radius: 0.5 })); console.log('  ', info(m), 'surfaces', kinds(m)); }

console.log('\n# offset: wall (shell from a sheet), chain');
m = new K.Model(); const sheet = await K.draw.rectangle(m, { corners: rect(0, 0, 6, 4, 0) });
say('  wall 0.3 on a flat sheet -> slab', await K.offset(m, { mode: 'wall', faceIds: sheet.created.faces, distance: 0.3 })); console.log('  ', info(m));
m = new K.Model(); const ch = await K.draw.line(m, { points: [[0, 0, 0], [6, 0, 0], [6, 4, 0]] });
say('  chain offset 0.5 of an open L', await K.offset(m, { mode: 'chain', edgeIds: ch.value.halfEdgeIds, distance: 0.5 })); console.log('  ', info(m));

console.log('\n# imprint / intersect of two solids, classifyPointInBody, pickEdge, intersectEdges');
m = new K.Model(); await box(m, 0, 0, 4, 4, 0, 3);
{ const q = K.query(m); console.log('  classifyPointInBody inside/outside:', q.classifyPointInBody([1, 1, 1]), q.classifyPointInBody([9, 9, 9]));
  console.log('  pickFace:', JSON.stringify(q.pickFace([2, 2, 10], [0, 0, -1])), '\n  pickEdge:', JSON.stringify(q.pickEdge([0.01, 2, 10], [0, 0, -1], 0.1)));
  console.log('  bounds:', JSON.stringify(q.bounds()), '| edgeLength:', q.edgeLength(q.edgeIds()[0])); }

console.log('\n# viewDrawing (hidden-line elevation) -> SVG');
m = new K.Model(); await box(m, 0, 0, 4, 3, 0, 3);
{ const win = await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }); await K.offset(m, { mode: 'push', faceIds: [win.created.faces[0]], distance: -0.2 });
  const t = performance.now(); let d; try { d = K.viewDrawing(m, { direction: [0, 1, 0], scale: 1 / 50 }); } catch (e) { console.log('  threw', e.message); }
  if (d) { console.log('  viewDrawing keys:', Object.keys(d).join(','), '| lines', d.lines?.length, '| faces', d.faces?.length, '| ms', (performance.now() - t).toFixed(1));
    const svg = K.paperPageSvg(d); console.log('  svg length', svg.length, 'starts', svg.slice(0, 90).replace(/\n/g, ' ')); } }
console.log('  viewStyles:', Object.keys(K.viewStyles).join(' '));
