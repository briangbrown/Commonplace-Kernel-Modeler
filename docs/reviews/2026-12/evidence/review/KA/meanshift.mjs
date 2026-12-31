// Why Follow Me lands 0.1 ft low when the path starts on the middle of a profile edge:
// the outline in the original part has the path's vertex on it; the isolated clone does not.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const m = new K.Model();
const path = await K.draw.line(m, { points: [[0, 0, 0], [10, 0, 0], [10, 6, 0]] });
const prof = await K.draw.line(m, { points: [[0, -0.25, 0], [0, 0.25, 0], [0, 0.25, 1], [0, -0.25, 1]], closed: true });
const q = K.query(m); const f = prof.created.faces[0];
const mean = (qq, id) => { const o = qq.face(id).outline.map((v) => qq.position(v)); return [o.length, o.reduce((s, p) => s + p[2], 0) / o.length]; };
console.log('original part: outline vertices and mean z =', mean(q, f).join(', '));
const c = m.clone(); const qc = K.query(c);
const keep = new Set(qc.face(f).edgeIds.map((e) => qc.edgeIdOf(e)));
const r = await K.erase(c, { entityIds: qc.edgeIds().filter((e) => !keep.has(e)) });
console.log('isolated clone (path edges erased):', r.ok, 'outline vertices and mean z =', mean(qc, f).join(', '));
