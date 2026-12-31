// What happens to the ids of a window's corners when it is cut through a wall, and when the cut face is moved by a transform afterwards.
// Run: node window.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'annoprobe003' });
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code} ${r?.error?.message}`); return r; };
const q = (m) => K.query(m), D = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const vAt = (m, p) => q(m).vertexIds().filter((id) => D(q(m).position(id), p) < 1e-9);
async function box(m, x0, y0, w, d, h) { const r = must(await K.draw.rectangle(m, { corners: [[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0, y0 + d, 0]] }), 'rect'); must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push'); }
const ring = [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]];
const inner = (m) => q(m).faceIds().find((f) => { const F = q(m).face(f); return F.normal && Math.abs(F.normal[1] + 1) < 1e-6 && Math.abs((F.area ?? 0) - 1) < 1e-9; });
for (const [name, depth] of [['recess 0.5 deep', -0.5], ['cut through, 3 deep', -3]]) {
  const m = new K.Model(); await box(m, 0, 0, 5, 3, 3); must(await K.draw.rectangle(m, { corners: ring }), 'win');
  const before = ring.map((p) => vAt(m, p)); const r = must(await K.offset(m, { mode: 'push', faceIds: [inner(m)], distance: depth }), 'cut'); const after = ring.map((p) => vAt(m, p));
  console.log(name, '\n  before', JSON.stringify(before), '\n  after ', JSON.stringify(after), '\n  old ids now at', JSON.stringify(before.map(([v]) => q(m).position(v))), '\n  created vertices', r.created.vertices.length, 'closed', q(m).bodies().every((b) => b.closed)); }
// a sill raised: the lower face of the hole pushed up 0.2
{ const m = new K.Model(); await box(m, 0, 0, 5, 3, 3); must(await K.draw.rectangle(m, { corners: ring }), 'win'); must(await K.offset(m, { mode: 'push', faceIds: [inner(m)], distance: -3 }), 'cut');
  const [a] = vAt(m, [1, 0, 1]); const sill = q(m).faceIds().find((f) => { const F = q(m).face(f); return F.normal && F.normal[2] > 0.99 && F.outline.includes(a); });
  must(await K.offset(m, { mode: 'push', faceIds: [sill], distance: 0.2 }), 'sill'); console.log('sill raised 0.2: corner id now at', JSON.stringify(q(m).position(a))); }
// a flat face with a round hole and one curved wall: cost and value of one face's area
