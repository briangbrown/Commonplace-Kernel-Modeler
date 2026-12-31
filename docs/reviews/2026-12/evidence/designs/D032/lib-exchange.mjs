// Build a definition from whole solids: mine, except the solids of `take`, which come from theirs. Public verbs only.
import { K, must, save, open, stored } from './lib.mjs';
export const bodies = (m) => K.query(m).bodies().map((x) => [...(x.faceIds ?? x.faces ?? [])]);
export const edgesOf = (m, faces) => { const q = K.query(m); return [...new Set(faces.flatMap((f) => q.face(f).edges ?? q.face(f).edgeIds ?? []))]; };
// A solid is followed by the face ids it shares with the base. A solid with none is an addition of its side.
export const changedSolids = (base, side) => { const t = new Set(K.diff(base, side).faces.filter((l) => l.kind !== 'made').map((l) => l.face)); return t; };
export async function only(doc, keep) { const m = open(doc); const drop = bodies(m).filter((b) => !keep(b)).flat(); if (drop.length) must(await K.erase(m, { entityIds: edgesOf(m, drop) }), 'erase'); return m; }
export async function exchange(mineDoc, theirDoc, inTake) {
  const out = await only(mineDoc, (b) => !inTake(b)); const solid = await only(theirDoc, inTake);
  if (!bodies(solid).length) return { ok: true, model: out };
  if (!bodies(out).length) return { ok: true, model: solid };
  const r = await K.unite(out, { other: solid }, { exactOnly: true }).catch((e) => ({ ok: false, error: { code: 'threw ' + e.message.slice(0, 60) } }));
  return r.ok ? { ok: true, model: out } : { ok: false, code: r.error.code };
}
