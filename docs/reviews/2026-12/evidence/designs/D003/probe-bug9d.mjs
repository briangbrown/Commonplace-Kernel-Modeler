// BUG-9, ring case: look at each step of the detach.
import { K, P, rect, vol, summary, FT } from './k.mjs';
await K.loadKernel();
const show = (label, x) => console.log(label, JSON.stringify(x));
const res = (r) => ({ ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), made: r.created?.faces?.length, removedFaces: r.removed?.faces?.length });
const must = (r) => { if (!r.ok) throw new Error(r.error?.code + ': ' + r.error?.message); return r; };
const faces = (m) => { const q = K.query(m); return q.faceIds().map((f) => { const r = q.face(f); return { id: f.slice(-4), n: r.normal?.map((v) => +v.toFixed(1)).join(','), area: +(r.area / FT / FT).toFixed(2), holes: r.holes.length, outline: r.outline.length, z: [...new Set(r.outline.map((v) => +(q.position(v)[2] / FT).toFixed(1)))].join('/') }; }); };

async function ring(divide) {
  const m = new K.Model(), q = K.query(m);
  let r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 20, 14) }));
  r = must(await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }));
  const fresh = new Set(r.created.vertices), corner = new Set();
  for (const h of r.created.halfEdges) { const id = q.edgeIdOf(h), e = id && q.edge(id); if (e && fresh.has(e.start) !== fresh.has(e.end)) corner.add(id); }
  if (corner.size) must(await K.erase(m, { entityIds: [...corner] }));
  if (divide) must(await K.draw.line(m, { points: [P(10, 0.5, 0), P(10, 13.5, 0)] }));
  const ringId = q.faceIds().find((f) => q.face(f).holes.length);
  return { m, q, ringId };
}

// Control: undivided floor, the application's workaround 1 (erase the one floor face, then push).
{
  const { m, q, ringId } = await ring(false);
  const floor = q.faceIds().find((f) => f !== ringId);
  show('control: erase floor', res(await K.erase(m, { entityIds: [floor] })));
  show('control: faces before push', faces(m));
  show('control: push', res(await K.offset(m, { mode: 'push', faceIds: [ringId], distance: 9 * FT })));
  show('control: after', summary(m));
}
// Divided floor: erase both halves at once, then the wire.
{
  const { m, q, ringId } = await ring(true);
  show('divided: faces at start', faces(m));
  const others = q.faceIds().filter((f) => f !== ringId);
  const edges = new Set(); for (const f of others) for (const e of q.face(f).edgeIds) edges.add(q.edgeIdOf(e));
  show('divided: erase both halves', res(await K.erase(m, { entityIds: others })));
  show('divided: faces after erase', faces(m));
  const wires = [...edges].filter((e) => q.kindOf(e) === 'edge' && q.edge(e)?.wire);
  show('divided: wires', wires.length);
  if (wires.length) show('divided: erase wires', res(await K.erase(m, { entityIds: wires })));
  show('divided: faces after wires', faces(m));
  show('divided: counts', q.counts());
  show('divided: push', res(await K.offset(m, { mode: 'push', faceIds: [ringId], distance: 9 * FT })));
  show('divided: faces after push', faces(m));
  show('divided: after', summary(m));
}
// Divided floor: erase the dividing edge first (the halves merge), then the application's workaround.
{
  const { m, q, ringId } = await ring(true);
  const div = q.edgeIds().find((e) => { const r = q.edge(e); return r.faceIds.length === 2 && !r.faceIds.includes(ringId); });
  show('merge: erase divider', res(await K.erase(m, { entityIds: [div] })));
  show('merge: faces', faces(m));
}
