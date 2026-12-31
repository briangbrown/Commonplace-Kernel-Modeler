// Workaround 6 as the application writes it (function isolate in app.js), run on a ring whose floor is divided by a line.
import { K, P, rect, summary, FT } from './k.mjs';
await K.loadKernel();
const must = (r) => { if (!r.ok) throw new Error(r.error?.code + ': ' + r.error?.message); return r; };
async function isolate(model, faceIds, edgeIds = []) {       // copied from app.js at 1ee354c, with `must` simplified
  const q = K.query(model);
  const keepF = new Set(faceIds);
  const others = q.faceIds().filter((f) => !keepF.has(f));
  if (others.length) must(await K.erase(model, { entityIds: others }));
  const keepE = new Set(edgeIds.map((e) => q.edgeIdOf(e)).filter(Boolean));
  for (const f of keepF) for (const e of q.face(f)?.edgeIds || []) keepE.add(q.edgeIdOf(e));
  const loose = q.edgeIds().filter((e) => !keepE.has(e));
  let made = 0;
  if (loose.length) made = must(await K.erase(model, { entityIds: loose })).created.faces.length;
  return made;
}
const m = new K.Model(), q = K.query(m);
let r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 20, 14) }));
r = must(await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }));
const fresh = new Set(r.created.vertices), corner = new Set();
for (const h of r.created.halfEdges) { const id = q.edgeIdOf(h), e = id && q.edge(id); if (e && fresh.has(e.start) !== fresh.has(e.end)) corner.add(id); }
must(await K.erase(m, { entityIds: [...corner] }));
must(await K.draw.line(m, { points: [P(10, 0.5, 0), P(10, 13.5, 0)] }));
const ringId = q.faceIds().find((f) => q.face(f).holes.length);
console.log('faces before:', q.faceIds().length, '(the ring and two halves of the floor)');
const clone = m.clone();
const made = await isolate(clone, [ringId]);
const qc = K.query(clone);
console.log('isolate(clone, [ring]): faces the last erase made:', made, '| faces in the copy:', qc.faceIds().length, '(expected 1)');
console.log('areas ft2:', qc.faceIds().map((f) => +(qc.face(f).area / FT / FT).toFixed(1)).join(', '));
