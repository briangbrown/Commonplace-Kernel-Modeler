// BUG-9 repairs: cap the base after the push; detach neighbors before the push.
import { K, P, rect, vol, summary, FT } from './k.mjs';
await K.loadKernel();
const show = (label, x) => console.log(label, JSON.stringify(x));
const res = (r) => ({ ok: r.ok, code: r.error?.code, msg: r.error?.message, notices: r.notices?.map((n) => n.code), made: r.created?.faces?.length });

async function divided() {
  const m = new K.Model(); const q = K.query(m);
  await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) });
  await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] });
  // faces: which is the left half (x < 5)?
  const left = q.faceIds().find((f) => q.face(f).outline.every((v) => q.position(v)[0] <= 5 * FT + 1e-9));
  const right = q.faceIds().find((f) => f !== left);
  return { m, q, left, right };
}

// T1: push the left half, then cap its base with a closed line.
{
  const { m, q, left, right } = await divided();
  await K.offset(m, { mode: 'push', faceIds: [left], distance: 3 * FT });
  const cap = await K.draw.line(m, { points: rect(0, 0, 5, 10), closed: true });
  show('T1 cap', res(cap));
  show('T1 after cap', summary(m));
  const mp = q.massProperties();
  show('T1 shells', mp?.shells?.map?.((s) => ({ volume: +(s.volume / FT ** 3).toFixed(3), closed: s.closed })) ?? Object.keys(mp || {}));
  // a pocket in the front wall of the box: draw a 2x1 rectangle on the y=0 wall and push it in 1'
  const pocket = await K.draw.rectangle(m, { corners: [P(1, 0, 1), P(3, 0, 1), P(3, 0, 2), P(1, 0, 2)] });
  show('T1 pocket outline', res(pocket));
  if (pocket.ok && pocket.created.faces.length) {
    const cut = await K.offset(m, { mode: 'push', faceIds: [pocket.created.faces[0]], distance: -1 * FT });
    show('T1 pocket push', res(cut));
    show('T1 after pocket', summary(m));
  }
  // now push the right half 5'
  const r2 = await K.offset(m, { mode: 'push', faceIds: [right], distance: 5 * FT });
  show('T1 push right half', res(r2));
  show('T1 after right push', summary(m));
  const cap2 = await K.draw.line(m, { points: rect(5, 0, 10, 10), closed: true });
  show('T1 cap right', res(cap2));
  show('T1 after right cap', summary(m));
}

// T2: detach the neighbor before the push (generalized workaround 1), by clone-and-erase.
{
  const { m, q, left, right } = await divided();
  const other = m.clone();
  await K.erase(other, { entityIds: [left] });
  const er = await K.erase(m, { entityIds: [right] });
  show('T2 erase right from original', res(er));
  show('T2 original before push', summary(m));
  const r = await K.offset(m, { mode: 'push', faceIds: [left], distance: 3 * FT });
  show('T2 push', res(r));
  show('T2 after push', summary(m));
  show('T2 detached neighbor', summary(other));
}
