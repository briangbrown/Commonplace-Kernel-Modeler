// node random3.mjs <pairs> <seed>: two edits a side on a model of seven solids, one with a round recess and one a cylinder. The merge is compared with the four edits made in sequence.
import { K, newModel, must, save, open, stored, box, push, rect, facts, idsOf } from './lib.mjs';
import { bodies, only } from './lib-exchange.mjs'; import { mergeDefinition, crossings } from './define.mjs';
let s = +(process.argv[3] ?? 1); const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; const pickOf = (a) => a[Math.floor(rnd() * a.length)];
const m0 = newModel(); await box(m0, 0, 0, 0, 4, 3, 2.5); await box(m0, 6, 0, 0, 3, 3, 2.5); await box(m0, 11, 0, 0, 2, 2, 3); await box(m0, 15, 0, 0, 3, 2, 2.5); await box(m0, 20, 0, 0, 2, 2, 2.5);
{ const r = await rect(m0, [[0.5, 0, 0.8], [1.3, 0, 0.8], [1.3, 0, 1.6], [0.5, 0, 1.6]]); await push(m0, r.created.faces[0], -0.2); const c = must(await K.draw.circle(m0, { center: [7.5, 1.5, 2.5], radius: 0.6, normal: [0, 0, 1] }), 'circle'); await push(m0, c.created.faces[0], -0.4); const d = must(await K.draw.circle(m0, { center: [26, 1, 0], radius: 1, normal: [0, 0, 1] }), 'circle'); await push(m0, d.created.faces[0], 2.5); }
const B = stored(save(m0)); const P = (q, v) => q.position(v); console.log('base', JSON.stringify(facts(m0)), bodies(m0).length, 'solids');
const flat = (q, f) => { try { return q.faceSurface(f)?.kind === 'plane'; } catch { return false; } };
function choose() {
  const m = open(B), q = K.query(m); const f = pickOf(bodies(m).flat()); const o = [...q.face(f).outline].map((v) => P(q, v)); const kind = pickOf(['push', 'window', 'window', 'line', 'box']);
  if (kind === 'box') { const x0 = +(rnd() * 26).toFixed(2), y0 = +(6 + rnd() * 20).toFixed(2); return { kind, run: (x) => box(x, x0, y0, 0, 1, 1, 1) }; }
  if (!flat(q, f)) return null; if (kind === 'push') { const d = +((rnd() - 0.4) * 1.2).toFixed(2) || 0.3; return { kind, run: (x) => push(x, f, d) }; }
  if (o.length !== 4) return null; const u = [0, 1, 2].map((i) => o[1][i] - o[0][i]), v = [0, 1, 2].map((i) => o[3][i] - o[0][i]); const at = (a, b) => [0, 1, 2].map((i) => o[0][i] + u[i] * a + v[i] * b);
  if (kind === 'line') { const a = 0.15 + rnd() * 0.7; return { kind, run: async (x) => must(await K.draw.line(x, { points: [at(a, 0), at(a, 1)] }), 'line') }; }
  const a = 0.1 + rnd() * 0.5, b = 0.1 + rnd() * 0.5, w = 0.15 + rnd() * 0.2, h = 0.15 + rnd() * 0.2, d = -(0.05 + rnd() * 0.15);
  return { kind, run: async (x) => { const z = await rect(x, [at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)]); await push(x, z.created.faces[0], d); } };
}
const area = (m) => { const q = K.query(m); return +bodies(m).flat().reduce((t, f) => t + (q.face(f).area ?? 0), 0).toFixed(6); };
const vol = async (doc, ids) => { const m = await only(doc, (b) => b.some((f) => ids.has(f))); return bodies(m).length ? facts(m).vol : 0; };
const bool = async (verb, a, other) => K[verb](a, { other }, { exactOnly: true }).catch((e) => ({ ok: false, error: { code: 'threw' } }));
async function combine(b, m, y) { const rem = open(stored(save(b))), r1 = await bool('subtract', rem, open(stored(save(y)))); const add = open(stored(save(y))), r2 = await bool('subtract', add, open(stored(save(b)))); const out = open(stored(save(m))); for (const [r, x, verb] of [[r1, rem, 'subtract'], [r2, add, 'unite']]) { if (!r.ok) { if (r.error.code !== 'empty-result') return null; continue; } if (!(await bool(verb, out, x)).ok) return null; } return out; }
const tally = {}; const note = (k, ex) => { (tally[k] ??= { n: 0, ex: [] }).n++; if (ex && tally[k].ex.length < 4) tally[k].ex.push(ex); }; const N = +(process.argv[2] ?? 60); let ms = [];
for (let i = 0; i < N; i++) {
  const e = [choose(), choose(), choose(), choose()]; if (e.some((x) => !x)) { note('- no edit drawn'); continue; } const names = e.slice(0, 2).map((x) => x.kind).join('+') + ' | ' + e.slice(2).map((x) => x.kind).join('+');
  let mine, theirs, seq; try { mine = open(B); await e[0].run(mine); await e[1].run(mine); theirs = open(B); await e[2].run(theirs); await e[3].run(theirs); } catch { note('- an edit was refused'); continue; }
  const dm = stored(save(mine)), dy = stored(save(theirs)); try { seq = open(dm); await e[2].run(seq); await e[3].run(seq); seq = { vol: facts(seq).vol, area: area(seq) }; } catch { seq = null; }
  for (const side of ['mine', 'theirs']) {
    const t = performance.now(); let r; try { r = await mergeDefinition(B, dm, dy, () => side, process.argv[4] ?? 'ids'); } catch (x) { note(`threw: ${x.message.slice(0, 90)}`); continue; } ms.push(performance.now() - t);
    const q = r.questions; const label = q.length ? `asked (${[...new Set(q.map((x) => x.why.split(':')[0]))].join(', ')}), ${side}` : 'no question'; if (!q.length && side === 'theirs') continue;
    if (!r.ok) { note(`${label}: kernel refused to assemble (${r.code})`, names); continue; }
    const x = facts(r.model), src = new Set([...idsOf(dm.mesh), ...idsOf(dy.mesh)]), fresh = [...idsOf(save(r.model).mesh)].filter((id) => !src.has(id)).length;
    if (!q.length) { const eq = seq && Math.abs(seq.vol - x.vol) < 1e-5 && Math.abs(seq.area - area(r.model)) < 1e-5; note(`no question${r.merged ? ', a solid merged by record' : ''}: ${x.problems ? 'PROBLEMS' : seq ? eq ? 'equal to the edits in sequence' : 'NOT equal to the edits in sequence' : 'no sequence to compare'}, new ids ${fresh ? 'yes' : 'none'}`, eq ? null : `${names} got ${x.vol}/${area(r.model)} seq ${seq?.vol}/${seq?.area}`); }
    else { const other = side === 'mine' ? dm : dy; let want = 0; const inQ = new Set(q.flatMap((y) => [...y.g.ids])); want = await vol(other, inQ); const rest = facts(await only(stored(save(r.model)), (b) => b.some((f) => inQ.has(f)))).vol ?? 0; note(`${label}: ${!x.problems && Math.abs(want - rest) < 1e-5 && !fresh ? 'the chosen solids, exactly, ids kept' : 'DIFFERS'}`, !x.problems && Math.abs(want - rest) < 1e-5 && !fresh ? null : `${names} want ${want} got ${rest} fresh ${fresh} problems ${x.problems}`);
      if (side === 'mine' && q.length === 1) { const g = q[0].g, k = (b) => b.some((f) => g.ids.has(f)); const [b, m, y] = [await only(B, k), await only(dm, k), await only(dy, k)]; if (bodies(m).length && bodies(y).length) { const c = await combine(b, m, y); const sv = seq && +(seq.vol - facts(open(B)).vol).toFixed(5); const cv = c && +(facts(c).vol - facts(b).vol).toFixed(5); const oth = +((facts(open(dm)).vol - facts(open(B)).vol - (facts(m).vol - facts(b).vol)) + (facts(open(dy)).vol - facts(open(B)).vol - (facts(y).vol - facts(b).vol))).toFixed(5); note(`combined solid: ${!c ? 'kernel refused' : facts(c).problems ? 'PROBLEMS' : seq && Math.abs(cv + oth - sv) < 2e-5 ? 'volume as in sequence' : seq ? 'another volume than in sequence' : 'no sequence'}`, c && seq && Math.abs(cv + oth - sv) < 2e-5 ? null : names); } } }
  }
}
for (const [k, v] of Object.entries(tally).sort()) console.log(String(v.n).padStart(4), k, v.ex.length ? '\n        ' + v.ex.join('\n        ') : ''); console.log('median ms per merge', ms.sort((a, b) => a - b)[ms.length >> 1].toFixed(0), 'max', ms.at(-1).toFixed(0));
