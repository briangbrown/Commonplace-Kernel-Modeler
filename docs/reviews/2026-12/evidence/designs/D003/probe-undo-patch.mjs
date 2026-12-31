// Can the read model be patched after undo, redo, an inset, an erase and a Boolean from what the frame re-emits?
// A copy of the display records is patched from each frame's re-emitted ids, then compared with records built afresh.
import { K, FT, rect } from './k.mjs';
await K.loadKernel();
const opts = { curvature: false, faceDebug: false };
const model = new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });
const q = K.query(model);
const tess = K.tessellate(model);
const faceIdsOfBox = [];
for (let i = 0; i < 100; i++) {
  const x = (i % 10) * 6, y = Math.floor(i / 10) * 6;
  const r = await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: rect(x, y, x + 4, y + 4) }, height: 4 * FT });
  if (!r.ok) throw new Error('box ' + r.error.code);
  faceIdsOfBox.push(r.created.faces);
}
const key = (a) => Array.from(a).join(',');
const faceRec = (f) => ({ pos: key(f.positions), nrm: key(f.normals), color: f.face.color ?? null });
const edgeRec = (e) => ({ pts: key(e.points), soft: e.soft, s: e.startId, e: e.endId });
const build = (frame) => ({ faces: new Map(frame.faces.map((f) => [f.face.id, faceRec(f)])), edges: new Map(frame.edges.map((e) => [e.id, edgeRec(e)])) });
// the patched copy
let f0 = tess.frame(opts);
const copy = build(f0);
const patch = (frame) => {
  const liveF = new Set(frame.faces.map((f) => f.face.id)), liveE = new Set(frame.edges.map((e) => e.id));
  let removed = 0;
  for (const id of [...copy.faces.keys()]) if (!liveF.has(id)) { copy.faces.delete(id); removed++; }
  for (const id of [...copy.edges.keys()]) if (!liveE.has(id)) { copy.edges.delete(id); removed++; }
  const byF = new Map(frame.faces.map((f) => [f.face.id, f])), byE = new Map(frame.edges.map((e) => [e.id, e]));
  let chF = 0, chE = 0;
  for (const id of frame.reemittedFaces) { const r = faceRec(byF.get(id)), c = copy.faces.get(id); if (!c || c.pos !== r.pos || c.nrm !== r.nrm || c.color !== r.color) chF++; copy.faces.set(id, r); }
  for (const id of frame.reemittedEdges) { const r = edgeRec(byE.get(id)), c = copy.edges.get(id); if (!c || c.pts !== r.pts || c.soft !== r.soft || c.s !== r.s || c.e !== r.e) chE++; copy.edges.set(id, r); }
  return { reF: frame.reemittedFaces.length, reE: frame.reemittedEdges.length, removed, chF, chE };
};
const same = () => {
  // records built afresh from a new tessellation of the same model
  const fresh = build(K.tessellate(model).frame(opts));
  let diff = 0;
  if (fresh.faces.size !== copy.faces.size || fresh.edges.size !== copy.edges.size) diff++;
  for (const [id, r] of fresh.faces) { const c = copy.faces.get(id); if (!c || c.pos !== r.pos || c.nrm !== r.nrm || c.color !== r.color) diff++; }
  for (const [id, r] of fresh.edges) { const c = copy.edges.get(id); if (!c || c.pts !== r.pts || c.soft !== r.soft || c.s !== r.s || c.e !== r.e) diff++; }
  return diff;
};
const step = async (label, fn) => {
  const r = await fn();
  const p = patch(tess.frame(opts));
  console.log(label.padEnd(34), 'ok', r === true || r?.ok, r?.error?.code ?? '', '| re-emitted faces', p.reF, 'edges', p.reE, '| of those, changed in content', p.chF, p.chE, '| removed', p.removed, '| differences from a fresh build', same(), '| faces', copy.faces.size);
};
const top = (i) => faceIdsOfBox[i].find((id) => { const f = q.face(id); return f && f.normal && f.normal[2] > 0.9; });
await step('start', async () => true);
await step('push the top of box 0 by 3 ft', () => K.offset(model, { mode: 'push', faceIds: [top(0)], distance: 3 * FT }));
await step('undo', async () => K.undo(model));
await step('redo', async () => K.redo(model));
await step('undo again', async () => K.undo(model));
await step('inset the top of box 1 by 6 in', () => K.offset(model, { mode: 'inset', faceIds: [top(1)], distance: 0.5 * FT }));
await step('undo', async () => K.undo(model));
await step('erase the top of box 2', () => K.erase(model, { entityIds: [top(2)] }));
await step('undo', async () => K.undo(model));
await step('line across the top of box 3', () => K.draw.line(model, { points: [[18 * FT, 2 * FT, 4 * FT], [22 * FT, 2 * FT, 4 * FT]] }));
await step('undo', async () => K.undo(model));
await step('redo', async () => K.redo(model));
const other = new K.Model();
await K.draw.cuboid(other, { base: { kind: 'rectangle', corners: rect(26, 2, 30, 6) }, height: 4 * FT });
await step('unite a box across boxes 4 and 14', () => K.unite(model, { other }));
await step('undo', async () => K.undo(model));
await step('redo', async () => K.redo(model));
// twenty random pushes with undo and redo mixed in
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let bad = 0, n = 0, undone = 0, whole = 0;
for (let k = 0; k < 40; k++) {
  const roll = rnd();
  if (roll < 0.25) { K.undo(model); undone++; } else if (roll < 0.4) { K.redo(model); } else {
    const i = 10 + Math.floor(rnd() * 80); const t = top(i);
    if (t) await K.offset(model, { mode: 'push', faceIds: [t], distance: (rnd() < 0.5 ? 1 : -1) * FT });
  }
  const p = patch(tess.frame(opts)); n++; if (same() !== 0) bad++; if (p.reF > 50) whole++;
}
console.log('40 random pushes, undos and redos: steps where the patched copy differed from a fresh build:', bad, 'of', n, '| steps that re-emitted more than 50 faces:', whole);
