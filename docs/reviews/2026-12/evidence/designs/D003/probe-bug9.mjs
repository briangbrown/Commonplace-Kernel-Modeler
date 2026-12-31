// BUG-9: what the kernel does when a flat face with a coplanar neighbor is pushed, and which repairs close the shell.
import { K, P, rect, vol, summary, FT } from './k.mjs';
await K.loadKernel();
const show = (label, x) => console.log(label, JSON.stringify(x));

// Case A: a 10' square divided by a line; push one half 3'.
{
  const m = new K.Model();
  const q = K.query(m);
  let r = await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) });
  show('A rectangle ok', r.ok);
  r = await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] });
  show('A divide ok', { ok: r.ok, faces: q.faceIds().length, notices: r.notices });
  const faces = q.faceIds();
  const dry = await K.offset(m, { mode: 'push', faceIds: [faces[0]], distance: 3 * FT }, { dryRun: true });
  show('A dry run', { ok: dry.ok, notices: dry.notices, err: dry.error?.code });
  r = await K.offset(m, { mode: 'push', faceIds: [faces[0]], distance: 3 * FT });
  show('A push', { ok: r.ok, notices: r.notices, err: r.error, created: r.created?.faces?.length, removed: r.removed?.faces?.length });
  show('A after push', summary(m));
  // which edges have fewer than two faces?
  const open = q.edgeIds().map((e) => q.edge(e)).filter((e) => e.faceIds.length !== 2).map((e) => ({ n: e.faceIds.length, a: q.position(e.start).map((v) => +(v / FT).toFixed(2)), b: q.position(e.end).map((v) => +(v / FT).toFixed(2)) }));
  show('A edges without exactly two faces', open);
  for (const f of q.faceIds()) { const fr = q.face(f); show('  face', { id: f, n: fr.normal?.map((v) => +v.toFixed(2)), area: +(fr.area / FT / FT).toFixed(2), z: [...new Set(fr.outline.map((v) => +(q.position(v)[2] / FT).toFixed(2)))] }); }
}
