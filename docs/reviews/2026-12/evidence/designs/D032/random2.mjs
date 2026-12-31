// Random pairs; each side makes two edits. Every solid changed on both sides is taken whole from one side, all other changes come from the side that made them.
// Checked: volume equals the sum of the chosen solids' volumes, no problem, no new id. node random2.mjs <pairs> <seed>
import { K, newModel, must, save, open, stored, box, push, rect, facts, idsOf } from './lib.mjs';
import { bodies, exchange, only } from './lib-exchange.mjs';
let s = +(process.argv[3] ?? 1); const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; const pickOf = (a) => a[Math.floor(rnd() * a.length)];
const m0 = newModel(); await box(m0, 0, 0, 0, 4, 3, 2.5); await box(m0, 6, 0, 0, 3, 3, 2.5); await box(m0, 11, 0, 0, 2, 2, 3); await box(m0, 15, 0, 0, 3, 2, 2.5); await box(m0, 20, 0, 0, 2, 2, 2.5);
{ const r = await rect(m0, [[0.5, 0, 0.8], [1.3, 0, 0.8], [1.3, 0, 1.6], [0.5, 0, 1.6]]); await push(m0, r.created.faces[0], -0.2); }
const B = stored(save(m0)); const P = (q, v) => q.position(v); const faceList = (m) => bodies(m).flat();
function choose() {
  const m = open(B), q = K.query(m); const f = pickOf(faceList(m)); const o = [...q.face(f).outline].map((v) => P(q, v)); const kind = pickOf(['push', 'window', 'line']);
  if (kind === 'push') { const d = +((rnd() - 0.4) * 1.2).toFixed(2) || 0.3; return (x) => push(x, f, d); }
  if (o.length !== 4) return null; const u = [0, 1, 2].map((i) => o[1][i] - o[0][i]), v = [0, 1, 2].map((i) => o[3][i] - o[0][i]); const at = (a, b) => [0, 1, 2].map((i) => o[0][i] + u[i] * a + v[i] * b);
  if (kind === 'line') { const a = 0.15 + rnd() * 0.7; return async (x) => must(await K.draw.line(x, { points: [at(a, 0), at(a, 1)] }), 'line'); }
  const a = 0.1 + rnd() * 0.5, b = 0.1 + rnd() * 0.5, w = 0.15 + rnd() * 0.2, h = 0.15 + rnd() * 0.2, d = -(0.05 + rnd() * 0.15);
  return async (x) => { const z = await rect(x, [at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)]); await push(x, z.created.faces[0], d); };
}
const volOf = async (doc, keep) => { const m = await only(doc, keep); return bodies(m).length ? facts(m).vol : 0; };
const tally = {}; const note = (k, ex) => { (tally[k] ??= { n: 0, ex: [] }).n++; if (ex && tally[k].ex.length < 5) tally[k].ex.push(ex); };
const N = +(process.argv[2] ?? 60);
for (let i = 0; i < N; i++) {
  const e = [choose(), choose(), choose(), choose()]; if (e.some((x) => !x)) { note('no edit drawn'); continue; }
  let mine, theirs; try { mine = open(B); await e[0](mine); await e[1](mine); theirs = open(B); await e[2](theirs); await e[3](theirs); } catch { note('an edit was refused'); continue; }
  const dm = stored(save(mine)), dy = stored(save(theirs)); const solids = bodies(open(B)).map((b) => new Set(b));
  const home = (b) => { const k = solids.findIndex((x) => b.some((f) => x.has(f))); return k; };
  const changed = (d) => { const t = K.diff(B, d).faces.filter((l) => l.kind === 'kept' || l.kind === 'removed').map((l) => l.face); return new Set(t.map((f) => solids.findIndex((x) => x.has(f)))); };
  const cm = changed(dm), cy = changed(dy); const both = [...cm].filter((k) => cy.has(k));
  for (const side of ['mine', 'theirs']) {
    const take = new Set([...cy].filter((k) => !cm.has(k) || side === 'theirs')); const inTake = (b) => take.has(home(b));
    const want = +(await volOf(dm, (b) => !inTake(b)) + await volOf(dy, inTake)).toFixed(6); const r = await exchange(dm, dy, inTake);
    const label = both.length ? 'a solid changed on both sides' : 'no solid changed on both sides';
    if (!r.ok) { note(`${label}, take ${side}: refused ${r.code}`); continue; }
    const x = facts(r.model); const src = new Set([...idsOf(dm.mesh), ...idsOf(dy.mesh)]); const fresh = [...idsOf(save(r.model).mesh)].filter((id) => !src.has(id)).length;
    const good = Math.abs(x.vol - want) < 1e-5 && !x.problems && !fresh;
    note(`${label}, take ${side}: ${good ? 'as expected, ids kept' : 'DIFFERS'}`, good ? null : `want ${want} got ${x.vol} problems ${x.problems} new ids ${fresh}`);
  }
}
for (const [k, v] of Object.entries(tally).sort()) console.log(String(v.n).padStart(4), k, v.ex.length ? '\n        ' + v.ex.join('\n        ') : '');
