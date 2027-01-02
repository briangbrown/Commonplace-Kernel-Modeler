// (copy of random.mjs, other buildings: an L, a gable, a turned box)
// node random-shapes.mjs <pairs> <seed> <out.json> [edits a side]: a test that the guard was not written for. Three buildings; random pushes, windows, lines
// and paint on random faces. Judged by what each edit was for, never by another method's answer.
import fs from 'node:fs';
import { createCore, open, ok, run, health, became, lineageOf, byPlace, Ask, K, harmed } from './house.mjs';
import { merge, Question } from './merge.mjs';
const N = +process.argv[2], n2 = +(process.argv[5] ?? 1); let s = +process.argv[3]; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, pick = (a) => a[Math.floor(rnd() * a.length)];
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => add(a, b, -1), dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0), near = (a, b) => Math.abs(a - b) < 1e-6;
const c0 = await createCore(); const prism = async (pts, h) => { const { faces } = await ok(c0.run('line', { points: pts, closed: true })); const f = c0.faces().find((x) => x.id === faces[0]); await ok(c0.run('push', { face: f.id, distance: f.normal.reduce((t, v) => t + v, 0) > 0 ? h : -h })); };
const T = (p) => [p[0] * .6 - p[1] * .8 + 40, p[0] * .8 + p[1] * .6, p[2]];
await prism([[0, 0, 0], [9, 0, 0], [9, 4, 0], [4, 4, 0], [4, 8, 0], [0, 8, 0]], 3); // an L
await prism([[20, 0, 0], [20, 6, 0], [20, 6, 3], [20, 3, 5], [20, 0, 3]], 8); // a house with a gable
await prism([[0, 0, 0], [7, 0, 0], [7, 5, 0], [0, 5, 0]].map(T), 3); // a turned box
const base = c0.save(), b0 = await open(base), walls = b0.faces().filter((f) => f.normal[2] > -0.5 && f.outline.length === 4);
const edgeAt = (p) => { const e = b0.edges().find((e) => { const d = sub(e.end, e.start), t = dot(sub(p, e.start), d) / dot(d, d); return t > -1e-9 && t < 1 + 1e-9 && Math.hypot(...sub(add(e.start, d, t), p)) < 1e-9; }); return { def: 'root', kind: 'edge', id: e.id, at: p }; };
function choose(not) {
  const f = pick(walls.filter((w) => !not.includes(w.id))), [o, p1, , p3] = f.outline, u = sub(p1, o), v = sub(p3, o), at = (a, b) => add(add(o, u, a), v, b), n = f.normal, host = { def: 'root', kind: 'face', id: f.id, at: at(.12, .12), plane: { normal: n, at: o } };
  const look = (c, p) => c.raw.doc.root.q.pickFace(add(p, n, 1.9), n.map((x) => -x)), high = (c, p) => { const h = look(c, p); return h && dot(sub(h.point, o), n); }, corners = [[.12, .12], [.88, .12], [.88, .88], [.12, .88]].map(([a, b]) => at(a, b));
  const kind = pick(['push', 'push', 'window', 'window', 'line', 'paint']);
  if (kind === 'push') { const d = +(rnd() < .75 ? .2 + rnd() * .6 : -.1 - rnd() * .1).toFixed(2); return { f: f.id, kind, cmd: [{ op: 'push', face: host, distance: d }], done: (c) => corners.every((p) => near(high(c, p) ?? 9, d)) }; }
  if (kind === 'paint') { const color = pick(['#ff0000', '#00ff00']); return { f: f.id, kind, cmd: [{ op: 'paint', faces: [host], color }], done: (c) => corners.every((p) => c.raw.doc.root.colors.get(look(c, p)?.faceId) === color) }; }
  if (kind === 'line') { const a = +(.3 + rnd() * .4).toFixed(3), p = at(a, 0), q = at(a, 1), ul = Math.hypot(...u), du = u.map((x) => x / ul), vl = Math.hypot(...v), dv = v.map((x) => x / vl);
    return { f: f.id, kind, cmd: [{ op: 'line', host, points: [p, q], ends: [edgeAt(p), edgeAt(q)] }], done: (c) => { const h = look(c, corners[0]); if (!h) return false; const ext = c.raw.doc.root.q.face(h.faceId).outline.map((x) => dot(sub(c.raw.doc.root.q.position(x), o), dv)); return [Math.min(...ext) + .03, Math.max(...ext) - .03].every((t) => { const m = add(add(o, u, a), dv, t), x = look(c, add(m, du, -.01)), y = look(c, add(m, du, .01)); return x && y && x.faceId !== y.faceId; }); } }; }
  const a = .2 + rnd() * .3, b = .2 + rnd() * .3, w = .1 + rnd() * .1, h = .1 + rnd() * .1, q = [at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)];
  return { f: f.id, kind: 'window', cmd: [{ op: 'rectangle', host, corners: q }, { op: 'push', face: { made: [0, 0] }, inward: n, distance: -.15 }], done: (c) => [[.03, .03], [.97, .03], [.97, .97], [.03, .97], [.5, .5]].every(([x, y]) => { const t = high(c, add(add(q[0], u, w * x), v, h * y)), s = high(c, corners[0]); return t !== null && t !== undefined && (near(t, s - .15) || (near(t, -.15) && s > .01)); }) };
}
const join = (list) => list.flatMap((e, i) => { const at = list.slice(0, i).reduce((t, x) => t + x.cmd.length, 0); return e.cmd.map((c) => (c.face?.made ? { ...c, face: { made: [c.face.made[0] + at, c.face.made[1]] } } : c)); });
const full = JSON.parse(JSON.stringify(K.saveModel(b0.raw.doc.root.model))); const plain = (x) => JSON.parse(JSON.stringify(x));
const make = async (list) => { const c = await open(base); c.raw.doc.root.model = K.loadModel(plain(full), { tolerances: 'keep' }).model; became.clear(); await run(c, plain(join(list))); return { text: c.save(), log: lineageOf(c), save: plain(K.saveModel(c.raw.doc.root.model)), c }; };
const out = [];
for (let i = 0; i < N; i++) {
  const side = () => { const l = []; for (let k = 0; k < n2; k++) l.push(choose(l.map((e) => e.f))); return l; }; const A = side(), B = side(); let a, b; try { a = await make(A); b = await make(B); } catch { out.push({ skip: 'an edit alone is refused' }); continue; }
  if (!A.every((e) => e.done(a.c)) || !B.every((e) => e.done(b.c)) || health(a.c).length || health(b.c).length) { out.push({ skip: 'an edit alone is not clean' }); continue; }
  const row = { d: [A, B].map((l) => l.flatMap((e) => e.cmd.map((c) => [c.op, c.distance, c.face?.id?.slice(-3) ?? c.host?.id.slice(-3)]))), A: A.map((e) => e.kind).join('+'), B: B.map((e) => e.kind).join('+'), same: A.some((e) => B.some((x) => x.f === e.f)), r: {} }; const judge = (c) => { const lost = [...A.filter((e) => !e.done(c)).map((e) => 'theirs ' + e.kind), ...B.filter((e) => !e.done(c)).map((e) => 'mine ' + e.kind), ...health(c)]; return { kind: lost.length ? 'wrong' : 'right', why: lost.join('; '), at: byPlace(c) }; };
  for (const how of ['plain', 'guard', 'after', 'effect']) { const c = await open(a.text), t = performance.now(); let r; try { await run(c, plain(join(B)), how === 'after' || how === 'effect' ? 'guard' : how, a.log); r = judge(c); if (how === 'effect') { const n = (x) => { const k = x.raw.doc.root.q.counts(); return [k.faceCount, k.edgeCount]; }; const [f0, e0] = n(b0), [f1, e1] = n(b.c), [f2, e2] = n(a.c), [f3, e3] = n(c); if (f3 - f2 !== f1 - f0 || e3 - e2 !== e1 - e0) throw new Ask('my edits made another number of faces or edges than at first'); } if (how === 'after' || how === 'effect') { const h = harmed(c, a.c, b0); if (h.length) throw new Ask(h.join(', ')); } r.ms = 0; } catch (e) { r = { kind: e instanceof Ask ? 'asks' : 'threw', why: e.message }; } row.r[how] = r; }
  const carry = () => [a, b].flatMap((x) => (x.log.get('root') ?? []).flatMap((l) => l.faces.filter((f) => f.kind === 'split').map((f) => [f.face, f.from[0]])));
  for (const how of ['records', 'rerun', 'rule']) { let r; try { r = judge(await open(await merge(base, a.text, b.text, how, { carry, full: () => [full, a.save, b.save].map(plain) }))); } catch (e) { r = { kind: e instanceof Question ? 'asks' : 'threw', why: e.message }; } row.r[how] = r; }
  out.push(row);
}
fs.writeFileSync(process.argv[4], JSON.stringify(out));
