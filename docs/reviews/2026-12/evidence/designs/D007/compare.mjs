// What does it cost the adapter to compare re-emitted display records with its own copy?
// One model of 400 boxes (2,400 faces). An erase is undone, which makes the frame list every face and edge.
import { K, FT, rect } from '../D003/k.mjs';
await K.loadKernel();
const opts = { curvature: false, faceDebug: false };
const model = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
const q = K.query(model);
const tess = K.tessellate(model);
const boxes = [];
const t0 = performance.now();
for (let i = 0; i < 400; i++) {
  const x = (i % 20) * 6, y = Math.floor(i / 20) * 6;
  const r = await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: rect(x, y, x + 4, y + 4) }, height: 4 * FT });
  if (!r.ok) throw new Error('box ' + r.error.code);
  boxes.push(r.created.faces);
}
console.log('built 400 boxes in', Math.round(performance.now() - t0), 'ms', JSON.stringify(q.counts()));
let frame = tess.frame(opts);
const copy = { faces: new Map(), edges: new Map() };
const put = (fr) => {
  for (const f of fr.faces) copy.faces.set(f.face.id, { positions: Float32Array.from(f.positions), normals: Float32Array.from(f.normals) });
  for (const e of fr.edges) copy.edges.set(e.id, { points: Float64Array.from(e.points) });
};
put(frame);
const eq = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
const compare = (fr) => {
  const byF = new Map(fr.faces.map((f) => [f.face.id, f])), byE = new Map(fr.edges.map((e) => [e.id, e]));
  let differ = 0, bytes = 0;
  for (const id of fr.reemittedFaces) { const f = byF.get(id), c = copy.faces.get(id); bytes += f.positions.byteLength + f.normals.byteLength; if (!c || !eq(c.positions, f.positions) || !eq(c.normals, f.normals)) differ++; }
  for (const id of fr.reemittedEdges) { const e = byE.get(id), c = copy.edges.get(id); bytes += e.points.byteLength; if (!c || !eq(c.points, e.points)) differ++; }
  return { differ, bytes };
};
const top = (i) => boxes[i].find((id) => { const f = q.face(id); return f && f.normal && f.normal[2] > 0.9; });
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const times = [], frames = [];
let last;
for (let k = 0; k < 9; k++) {
  const r = await K.erase(model, { entityIds: [top(k)] }); if (!r.ok) throw new Error(r.error.code);
  frame = tess.frame(opts); copy.faces.delete(top(k));
  await K.undo(model);
  const a = performance.now(); frame = tess.frame(opts); const b = performance.now();
  last = compare(frame); const c = performance.now();
  frames.push(b - a); times.push(c - b);
  last.reF = frame.reemittedFaces.length; last.reE = frame.reemittedEdges.length;
  put(frame);
}
console.log('frame after undo of an erase, ms, median of 9:', med(frames).toFixed(2), 'min', Math.min(...frames).toFixed(2));
console.log('comparison of the re-emitted records, ms, median of 9:', med(times).toFixed(2), 'min', Math.min(...times).toFixed(2), JSON.stringify(last));
// a push re-emits little: the comparison on the common path
const pt = [], pf = [];
for (let k = 20; k < 29; k++) {
  const r = await K.offset(model, { mode: 'push', faceIds: [top(k)], distance: 1 * FT }); if (!r.ok) throw new Error(r.error.code);
  const a = performance.now(); frame = tess.frame(opts); const b = performance.now(); last = compare(frame); const c = performance.now();
  pf.push(b - a); pt.push(c - b); last.reF = frame.reemittedFaces.length; last.reE = frame.reemittedEdges.length; put(frame);
}
console.log('frame after a push, ms, median of 9:', med(pf).toFixed(2), '| comparison, ms:', med(pt).toFixed(3), JSON.stringify(last));
