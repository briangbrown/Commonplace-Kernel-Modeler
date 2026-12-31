// Random pairs of edits on one definition, merged from stored forms, and compared with the same two edits made one after the other.
// node random.mjs <pairs> <seed>
import { K, newModel, must, save, open, stored, box, push, rect, facts } from './lib.mjs';
let s = +(process.argv[3] ?? 1); const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; const pickOf = (a) => a[Math.floor(rnd() * a.length)];
const m0 = newModel(); await box(m0, 0, 0, 0, 4, 3, 2.5); await box(m0, 6, 0, 0, 3, 3, 2.5); await box(m0, 11, 0, 0, 2, 2, 3); await box(m0, 15, 0, 0, 3, 2, 2.5);
{ const r = await rect(m0, [[0.5, 0, 0.8], [1.3, 0, 0.8], [1.3, 0, 1.6], [0.5, 0, 1.6]]); await push(m0, r.created.faces[0], -0.2); must(await K.draw.line(m0, { points: [[7.5, 0, 2.5], [7.5, 3, 2.5]] }), 'line'); }
const B = stored(save(m0));
const faceList = (m) => { const q = K.query(m); return q.bodies().flatMap((b) => [...(b.faceIds ?? b.faces ?? [])]); };
const P = (q, v) => q.position(v);
const newell = (pts) => { const n = [0, 0, 0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(...n); return l ? n.map((x) => x / l) : null; };
const shape = (m) => { const q = K.query(m); let area = 0, off = 0; for (const f of faceList(m)) { const r = q.face(f); area += r.area ?? 0; const o = [...r.outline].map((v) => P(q, v)); const n = newell(o); if (!n) continue; const hs = (r.holes ?? r.inner ?? []).flatMap((h) => [...h]).map((v) => P(q, v)); for (const p of [...o, ...hs]) off = Math.max(off, Math.abs(n[0] * (p[0] - o[0][0]) + n[1] * (p[1] - o[0][1]) + n[2] * (p[2] - o[0][2]))); } return { ...facts(m), area: +area.toFixed(6), off: +off.toFixed(6) }; };
// an edit is chosen on the base and named by face id and place, so the same edit can be made on another copy
function choose() {
  const m = open(B), q = K.query(m); const f = pickOf(faceList(m)); const r = q.face(f); const o = [...r.outline].map((v) => P(q, v)); const kind = pickOf(['push', 'push', 'window', 'window', 'line', 'box']);
  if (kind === 'push') { const d = +((rnd() - 0.4) * 1.2).toFixed(2) || 0.3; return { kind, f, run: (x) => push(x, f, d) }; }
  if (kind === 'box') { const x0 = +(rnd() * 20).toFixed(2), y0 = +(5 + rnd() * 10).toFixed(2); return { kind, f: '', run: (x) => box(x, x0, y0, 0, 1, 1, 1 + +rnd().toFixed(2) * 0 ) }; }
  const c = [0, 1, 2].map((i) => o.reduce((a, p) => a + p[i], 0) / o.length); const u = [0, 1, 2].map((i) => o[1][i] - o[0][i]), v = [0, 1, 2].map((i) => o[o.length - 1][i] - o[0][i]);
  if (o.length !== 4) return null;
  const at = (a, b) => [0, 1, 2].map((i) => o[0][i] + u[i] * a + v[i] * b);
  if (kind === 'line') { const a = 0.15 + rnd() * 0.7; return { kind, f, run: async (x) => must(await K.draw.line(x, { points: [at(a, 0), at(a, 1)] }), 'line') }; }
  const a = 0.1 + rnd() * 0.5, b = 0.1 + rnd() * 0.5, w = 0.15 + rnd() * 0.2, h = 0.15 + rnd() * 0.2, d = -(0.05 + rnd() * 0.15);
  return { kind, f, run: async (x) => { const z = await rect(x, [at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)]); await push(x, z.created.faces[0], d); } };
}
const touched = (d) => new Set(K.diff(B, d).faces.filter((l) => l.kind === 'kept' || l.kind === 'removed').map((l) => l.face));
const tally = {}; const note = (k, ex) => { (tally[k] ??= { n: 0, ex: [] }).n++; if (ex && tally[k].ex.length < 4) tally[k].ex.push(ex); };
const N = +(process.argv[2] ?? 100);
for (let i = 0; i < N; i++) {
  const f = choose(), g = choose(); if (!f || !g) { note('no edit drawn'); continue; }
  let mine, theirs, seq; try { mine = open(B); await f.run(mine); theirs = open(B); await g.run(theirs); } catch { note('an edit was refused'); continue; }
  try { seq = open(stored(save(mine))); await g.run(seq); seq = shape(seq); } catch { seq = null; }
  const dm = stored(save(mine)), dy = stored(save(theirs)); const a = touched(dm), b = touched(dy); const shared = [...a].filter((x) => b.has(x)).length;
  const r = await K.reconcile(B, dm, dy); const where = shared ? 'a face changed on both sides' : 'no face changed on both sides';
  if (!r.ok) { note(`${where}: conflict (${[...new Set(r.conflicts.map((c) => c.kind + (c.field ? '/' + c.field : '')))].sort().join(' ')})`); continue; }
  const x = shape(r.model); const flat = x.off < 1e-6; const eq = seq && Math.abs(x.vol - seq.vol) < 1e-5 && Math.abs(x.area - seq.area) < 1e-5;
  note(`${where}: clean, ${flat ? 'every face flat' : 'A FACE NOT FLAT'}, ${seq ? (eq ? 'equal to the edits in sequence' : 'NOT equal to the edits in sequence') : 'no sequence to compare'}`, eq && flat ? null : `${f.kind}+${g.kind} merged ${x.vol}/${x.area}/${x.faces} seq ${seq ? seq.vol + '/' + seq.area + '/' + seq.faces : '-'} off ${x.off}`);
}
for (const [k, v] of Object.entries(tally).sort()) console.log(String(v.n).padStart(4), k, v.ex.length ? '\n        ' + v.ex.join('\n        ') : '');
