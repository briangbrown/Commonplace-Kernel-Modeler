// BUG-9 repair candidate: before a push, detach every coplanar face joined to the pushed face when its body is a flat sheet.
import { K, P, rect, vol, summary, FT } from './k.mjs';
await K.loadKernel();
const show = (label, x) => console.log(label, JSON.stringify(x));
const res = (r) => ({ ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), made: r.created?.faces?.length });
const must = (r) => { if (!r.ok) throw new Error(r.error?.code + ': ' + r.error?.message); return r; };

/** Faces of the body of `faceId` when that body is a flat sheet (every face flat and coplanar); else null. */
function flatRegion(m, faceId) {
  const q = K.query(m), f = q.face(faceId), body = q.bodyOf(faceId);
  if (!f?.flat || !body || body.closed) return null;
  const p0 = q.position(f.outline[0]), n = f.normal;
  for (const g of body.faceIds) {
    const gf = q.face(g);
    if (!gf.flat) return null;
    const d = gf.normal[0] * n[0] + gf.normal[1] * n[1] + gf.normal[2] * n[2];
    if (Math.abs(Math.abs(d) - 1) > 1e-9) return null;
    const p = q.position(gf.outline[0]);
    const off = (p[0] - p0[0]) * n[0] + (p[1] - p0[1]) * n[1] + (p[2] - p0[2]) * n[2];
    if (Math.abs(off) > 1e-9) return null;
  }
  return body.faceIds;
}
/** Erase faces, then the bare wires they leave (as the application's eraseLoose does). */
async function eraseFacesAndWires(m, faceIds) {
  const q = K.query(m);
  const edges = new Set(); for (const f of faceIds) for (const e of q.face(f).edgeIds) edges.add(q.edgeIdOf(e));
  must(await K.erase(m, { entityIds: faceIds }));
  const wires = [...edges].filter((e) => q.kindOf(e) === 'edge' && q.edge(e)?.wire);
  if (wires.length) must(await K.erase(m, { entityIds: wires }));
}
/** The repaired push: returns { result, detached: Model|null }. */
async function pushSolid(m, faceId, distance) {
  const region = flatRegion(m, faceId);
  let detached = null;
  if (region && region.length > 1) {
    const others = region.filter((f) => f !== faceId);
    detached = m.clone();
    await eraseFacesAndWires(detached, [faceId]);        // the clone keeps the neighbors
    await eraseFacesAndWires(m, others);                  // the model keeps the pushed face
  }
  const result = await K.offset(m, { mode: 'push', faceIds: [faceId], distance });
  const closed = K.query(m).bodyOf(faceId)?.closed ?? null;
  return { result, detached, expectedSolid: !!region, closed };
}

// (ii) divided square, one half pushed 3'
{
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  must(await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] }));
  const left = q.faceIds().find((f) => q.face(f).outline.every((v) => q.position(v)[0] <= 5 * FT + 1e-9));
  const out = await pushSolid(m, left, 3 * FT);
  show('(ii) divided square', { ...res(out.result), closed: out.closed, model: summary(m), detached: summary(out.detached) });
}
// (i) 20' x 14' ring, 6" inset, floor divided by a line, ring pushed 9'; then the brief's window cut
{
  const m = new K.Model(), q = K.query(m);
  let r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 20, 14) }));
  r = must(await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }));
  // workaround 4: erase the edges joining an old corner to a new one
  const fresh = new Set(r.created.vertices);
  const corner = new Set();
  for (const h of r.created.halfEdges) { const id = q.edgeIdOf(h), e = id && q.edge(id); if (e && fresh.has(e.start) !== fresh.has(e.end)) corner.add(id); }
  if (corner.size) must(await K.erase(m, { entityIds: [...corner] }));
  show('(i) after inset', summary(m));
  must(await K.draw.line(m, { points: [P(10, 0.5, 0), P(10, 13.5, 0)] }));   // divide the floor
  const ring = q.faceIds().find((f) => q.face(f).holes.length);
  show('(i) faces before push', { count: q.faceIds().length, ring: !!ring });
  const raw = m.clone();
  const rr = await K.offset(raw, { mode: 'push', faceIds: [ring], distance: 9 * FT });
  show('(i) raw kernel push', { ...res(rr), model: summary(raw) });
  const out = await pushSolid(m, ring, 9 * FT);
  show('(i) repaired push', { ...res(out.result), closed: out.closed, model: summary(m), detached: summary(out.detached) });
  // window: 4' x 4' through the front wall (y = 0 .. 0.5), sill at 3'
  const w = must(await K.draw.rectangle(m, { corners: [P(8, 0, 3), P(12, 0, 3), P(12, 0, 7), P(8, 0, 7)] }));
  const cut = await K.offset(m, { mode: 'push', faceIds: [w.created.faces[0]], distance: -0.5 * FT });
  show('(i) window cut', { ...res(cut), model: summary(m) });
}
// (iii) rectangle divided in three, the middle part pushed
{
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 12, 10) }));
  must(await K.draw.line(m, { points: [P(4, 0, 0), P(4, 10, 0)] }));
  must(await K.draw.line(m, { points: [P(8, 0, 0), P(8, 10, 0)] }));
  const mid = q.faceIds().find((f) => q.face(f).outline.every((v) => { const x = q.position(v)[0] / FT; return x >= 4 - 1e-9 && x <= 8 + 1e-9; }));
  const out = await pushSolid(m, mid, 2 * FT);
  show('(iii) middle of three', { ...res(out.result), closed: out.closed, model: summary(m), detached: summary(out.detached) });
}
// (iv) not a flat sheet: an open box without a lid, one wall pushed outward 1' (no detach expected)
{
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 4) }, height: 3 * FT }));
  const top = q.faceIds().find((f) => q.face(f).outline.every((v) => Math.abs(q.position(v)[2] - 3 * FT) < 1e-9));
  must(await K.erase(m, { entityIds: [top] }));
  const wall = q.faceIds().find((f) => Math.abs(q.face(f).normal[0] - 1) < 1e-9);
  show('(iv) open box before', summary(m));
  const out = await pushSolid(m, wall, 1 * FT);
  show('(iv) open box wall', { ...res(out.result), expectedSolid: out.expectedSolid, closed: out.closed, model: summary(m), detached: out.detached && summary(out.detached) });
}
// (v) a lone flat face (control)
{
  const m = new K.Model(), q = K.query(m);
  const r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  const out = await pushSolid(m, r.created.faces[0], 3 * FT);
  show('(v) lone face', { ...res(out.result), expectedSolid: out.expectedSolid, closed: out.closed, model: summary(m) });
}
