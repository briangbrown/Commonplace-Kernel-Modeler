// BUG-9 repair recipe: copy the neighbors out, erase them, erase the wires they leave, erase any face the kernel makes while erasing, then push.
import { K, P, rect, vol, summary, FT } from './k.mjs';
await K.loadKernel();
const show = (label, x) => console.log(label, JSON.stringify(x));
const res = (r) => ({ ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), made: r.created?.faces?.length });
const must = (r) => { if (!r.ok) throw new Error(r.error?.code + ': ' + r.error?.message); return r; };

/** The other faces of a flat open sheet that holds `faceId`; [] when the body is closed or not one flat sheet. */
function sheetNeighbors(m, faceId) {
  const q = K.query(m), f = q.face(faceId), body = q.bodyOf(faceId);
  if (!f?.flat || !body || body.closed || !f.normal) return [];
  const p0 = q.position(f.outline[0]), n = f.normal;
  for (const g of body.faceIds) {
    const gf = q.face(g);
    if (!gf.flat || !gf.normal) return [];
    const d = gf.normal[0] * n[0] + gf.normal[1] * n[1] + gf.normal[2] * n[2];
    const p = q.position(gf.outline[0]);
    const off = (p[0] - p0[0]) * n[0] + (p[1] - p0[1]) * n[1] + (p[2] - p0[2]) * n[2];
    if (Math.abs(Math.abs(d) - 1) > 1e-9 || Math.abs(off) > 1e-9) return [];
  }
  return body.faceIds.filter((g) => g !== faceId);
}
/** Keep only `keep` in the model: erase other faces, then loose edges, then any face the kernel made on the way. Returns rounds used. */
async function keepOnly(m, keep) {
  const q = K.query(m), keepSet = new Set(keep);
  let rounds = 0, refilled = 0;
  for (;;) {
    rounds++;
    const others = q.faceIds().filter((f) => !keepSet.has(f));
    if (others.length) must(await K.erase(m, { entityIds: others }));
    const keepE = new Set(); for (const f of keepSet) for (const e of q.face(f)?.edgeIds || []) keepE.add(q.edgeIdOf(e));
    const loose = q.edgeIds().filter((e) => !keepE.has(e));
    if (loose.length) { const r = must(await K.erase(m, { entityIds: loose })); refilled += r.created.faces.length; }
    if (q.faceIds().every((f) => keepSet.has(f)) && q.edgeIds().every((e) => keepE.has(e))) break;
    if (rounds > 8) throw new Error('keepOnly did not settle');
  }
  return { rounds, refilled };
}
async function pushFromSheet(m, faceId, distance) {
  const others = sheetNeighbors(m, faceId);
  let detached = null, info = null;
  if (others.length) {
    detached = m.clone();
    const a = await keepOnly(detached, others);
    const b = await keepOnly(m, [faceId]);
    info = { neighbors: others.length, detachedRounds: a, keptRounds: b };
  }
  const result = await K.offset(m, { mode: 'push', faceIds: [faceId], distance });
  return { result, detached, info, closed: K.query(m).bodyOf(faceId)?.closed ?? null };
}
async function ring(lines) {
  const m = new K.Model(), q = K.query(m);
  let r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 20, 14) }));
  r = must(await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }));
  const fresh = new Set(r.created.vertices), corner = new Set();
  for (const h of r.created.halfEdges) { const id = q.edgeIdOf(h), e = id && q.edge(id); if (e && fresh.has(e.start) !== fresh.has(e.end)) corner.add(id); }
  if (corner.size) must(await K.erase(m, { entityIds: [...corner] }));
  for (const l of lines) must(await K.draw.line(m, { points: l }));
  return { m, q, ringId: q.faceIds().find((f) => q.face(f).holes.length) };
}
const report = (label, m, out) => show(label, { ...res(out.result), closed: out.closed, info: out.info, model: summary(m), detached: out.detached && summary(out.detached) });

{ // 1. ring, floor divided once, pushed 9'; then the window cut of the brief
  const { m, q, ringId } = await ring([[P(10, 0.5, 0), P(10, 13.5, 0)]]);
  const out = await pushFromSheet(m, ringId, 9 * FT); report('1 ring, floor in two', m, out);
  const w = must(await K.draw.rectangle(m, { corners: [P(8, 0, 3), P(12, 0, 3), P(12, 0, 7), P(8, 0, 7)] }));
  const cut = await K.offset(m, { mode: 'push', faceIds: [w.created.faces[0]], distance: -0.5 * FT });
  show('1 window cut', { ...res(cut), model: summary(m) });
}
{ // 2. ring, floor divided in four by a cross
  const { m, q, ringId } = await ring([[P(10, 0.5, 0), P(10, 13.5, 0)], [P(0.5, 7, 0), P(19.5, 7, 0)]]);
  show('2 faces before', q.faceIds().length);
  const out = await pushFromSheet(m, ringId, 9 * FT); report('2 ring, floor in four', m, out);
}
{ // 3. ring, undivided floor (today's workaround 1 case)
  const { m, q, ringId } = await ring([]);
  const out = await pushFromSheet(m, ringId, 9 * FT); report('3 ring, whole floor', m, out);
}
{ // 4. square in two, one half pushed 3'
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  must(await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] }));
  const left = q.faceIds().find((f) => q.face(f).outline.every((v) => q.position(v)[0] <= 5 * FT + 1e-9));
  const out = await pushFromSheet(m, left, 3 * FT); report('4 square in two', m, out);
}
{ // 5. an island: a 4' square drawn inside a 10' square, the island pushed 3'
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  const r = must(await K.draw.rectangle(m, { corners: rect(3, 3, 7, 7) }));
  const island = q.faceIds().find((f) => !q.face(f).holes.length);
  show('5 faces before', q.faceIds().map((f) => ({ holes: q.face(f).holes.length, area: +(q.face(f).area / FT / FT).toFixed(1) })));
  const raw = m.clone(); const rr = await K.offset(raw, { mode: 'push', faceIds: [island], distance: 3 * FT });
  show('5 raw kernel push', { ...res(rr), model: summary(raw) });
  const out = await pushFromSheet(m, island, 3 * FT); report('5 island', m, out);
}
{ // 6. the surrounding face of case 5 pushed instead (a ring whose hole holds the island)
  const m = new K.Model(), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  must(await K.draw.rectangle(m, { corners: rect(3, 3, 7, 7) }));
  const outer = q.faceIds().find((f) => q.face(f).holes.length);
  const out = await pushFromSheet(m, outer, 3 * FT); report('6 surround of island', m, out);
}
{ // 7. undo: one history step per kernel call? count steps the repaired push adds
  const hist = new K.MeshHistory({ maxStackSize: 400 });
  const m = new K.Model({ history: hist }), q = K.query(m);
  must(await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) }));
  must(await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] }));
  const before = hist.undoCount;
  const left = q.faceIds().find((f) => q.face(f).outline.every((v) => q.position(v)[0] <= 5 * FT + 1e-9));
  const others = sheetNeighbors(m, left);
  await keepOnly(m, [left]);
  must(await K.offset(m, { mode: 'push', faceIds: [left], distance: 3 * FT }));
  show('7 history steps added by the repaired push', hist.undoCount - before);
}
