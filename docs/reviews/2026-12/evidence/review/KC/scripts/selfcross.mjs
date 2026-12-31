// Does the validator gate stop an edit that passes one part of a solid through another part of it?
const K = await import(process.argv[2] || import.meta.dirname + '/../versions/v0.2.0/node_modules/@commonplace-technologies/kernel/index.js'); await K.loadKernel();
const { Matrix4 } = await import(import.meta.dirname + '/../versions/v0.2.0/node_modules/@commonplace-technologies/kernel/math.js');
const say = (l, r, m) => console.log(l, r.ok ? 'COMMITTED' : 'refused ' + r.error.code, '| notices', JSON.stringify((r.notices || []).map((n) => n.code)), '| problems', K.validate(m).problems.length, '| volume', K.query(m).massProperties()?.volume, '| closed', JSON.stringify(K.query(m).bodies().map((b) => b.closed)));
async function U() { // U-shaped prism: arms x 0..2 and x 6..8, base z 0..1, height 5, depth 3; volume 2*5*3*2 + 4*1*3 = 72
    const m = new K.Model(); const r = await K.draw.line(m, { closed: true, points: [[0,0,0],[8,0,0],[8,0,5],[6,0,5],[6,0,1],[2,0,1],[2,0,5],[0,0,5]] });
    const p = await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -3 }); if (!p.ok) throw new Error(p.error.message); return m; }
const faceAt = (m, x) => { const q = K.query(m); return q.faceIds().find((f) => q.face(f).outline.every((v) => Math.abs(q.position(v)[0] - x) < 1e-9)); };
for (const bend of ['fold', undefined]) { const m = await U(); if (bend) say('U built', { ok: true }, m);
    const r = await K.transformEntities(m, { entityIds: [faceAt(m, 2)], matrix: new Matrix4().makeTranslation(7, 0, 0) }, bend ? { bend } : undefined); say(`move inner arm face x=2 to x=9 (through the other arm) bend=${bend}`, r, m); }
{ const m = await U(); const r = await K.offset(m, { mode: 'push', faceIds: [faceAt(m, 2)], distance: 7 }); say('push the same face 7', r, m); }
{ const m = await U(); const r = await K.offset(m, { mode: 'move', faceIds: [faceAt(m, 2)], distance: 7 }); say('offset mode move 7', r, m); }
// Two posts on one base; an arm on post A points at post B but stops short. Move the arm's end face into and through post B.
async function posts() { const m = new K.Model(), q = K.query(m); const ok = (r) => { if (!r.ok) throw new Error(r.error.code + ' ' + r.error.message); return r; };
    ok(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0,0,0],[10,0,0],[10,4,0],[0,4,0]] }, height: 1 }));
    for (const [x0, x1] of [[1, 2], [6, 7]]) { const r = ok(await K.draw.rectangle(m, { corners: [[x0,1,1],[x1,1,1],[x1,3,1],[x0,3,1]] })); ok(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 6 })); }
    const r = ok(await K.draw.rectangle(m, { corners: [[2,1.5,3],[2,2.5,3],[2,2.5,4],[2,1.5,4]] })); ok(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 })); return m; }
console.log('--- arm into a post');
{ const m = await posts(); say('built (expect 40+12+12+2=66)', { ok: true }, m); }
for (const d of [2.5, 4]) { const m = await posts(); const r = await K.transformEntities(m, { entityIds: [faceAt(m, 4)], matrix: new Matrix4().makeTranslation(d, 0, 0) }, { bend: 'fold' }); say(`transform arm end by ${d} (true union ${d === 2.5 ? 68 : 69})`, r, m);
    if (r.ok) { const c = new K.Model(); await K.draw.cuboid(c, { base: { kind: 'rectangle', corners: [[6.2,0,3.2],[6.4,0,3.2],[6.4,1.2,3.2],[6.2,1.2,3.2]] }, height: 0.2 }); say('   then subtract a small box from post B', await K.subtract(m, { other: c }), m); } }
for (const d of [2.5, 4]) { const m = await posts(); say(`push arm end by ${d}`, await K.offset(m, { mode: 'push', faceIds: [faceAt(m, 4)], distance: d }), m); }
