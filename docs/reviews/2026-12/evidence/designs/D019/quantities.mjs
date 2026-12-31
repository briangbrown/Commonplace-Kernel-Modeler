// What massProperties answers for mixed bodies, what it costs, and how areas read in stretched copies.
// Run: node quantities.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'annoprobe002' });
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code} ${r?.error?.message}`); return r; };
const q = (m) => K.query(m);
async function box(m, x0, y0, w, d, h, z = 0) {
  const r = must(await K.draw.rectangle(m, { corners: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + d, z], [x0, y0 + d, z]] }), 'rect');
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push'); }
const out = {};
{ const m = new K.Model(); await box(m, 0, 0, 2, 2, 2); must(await K.draw.rectangle(m, { corners: [[5, 0, 0], [6, 0, 0], [6, 1, 0], [5, 1, 0]] }), 'sheet');
  const mp = q(m).massProperties(); out.boxAndLooseFace = { closed: mp.closed, volume: mp.volume, area: mp.area, shells: mp.shells.map((s) => [s.closed, s.volume, s.area]) }; }
{ const m = new K.Model(); await box(m, 0, 0, 4, 4, 4); const o = new K.Model(); await box(o, 1, 1, 2, 2, 2, 1); must(await K.subtract(m, { other: o }), 'sub');
  const mp = q(m).massProperties(); out.cavity = { closed: mp.closed, volume: mp.volume, area: mp.area, bodies: q(m).bodies().map((b) => b.closed), shells: mp.shells.map((s) => [s.closed, s.volume]) }; }
{ const m = new K.Model(); await box(m, 0, 0, 2, 2, 2); await box(m, 10, 0, 2, 2, 2);
  out.twoBoxes = q(m).massProperties().volume; }
const T = (els) => ({ elements: els });
const cof = (e, n) => { // cofactor matrix of the 3x3 part times n
  const a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10];
  const C = [[f * j - g * i, g * h - d * j, d * i - f * h], [c * i - b * j, a * j - c * h, b * h - a * i], [b * g - c * f, c * d - a * g, a * f - b * d]];
  const v = Array.isArray(n) ? n : [n.x, n.y, n.z]; return Math.hypot(...C.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])); };
{ // flat faces in a stretched copy: |cof(M) n| times the area, against a copy the kernel stretched
  const m = new K.Model(); await box(m, 0, 0, 4, 3, 2);
  const cyl = new K.Model(); const c = must(await K.draw.circle(cyl, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }), 'circle'); must(await K.offset(cyl, { mode: 'push', faceIds: [c.created.faces[0]], distance: 2 }), 'push');
  const e = [1, 0.3, 0, 0, 0, 2, 0, 0, 0.4, 0, 1.5, 0, 0, 0, 0, 1];
  let worst = 0;
  for (const src of [m, cyl]) { const s = src.clone(); const flat = q(src).faceIds().filter((f) => q(src).face(f).flat);
    const calc = new Map(flat.map((f) => [f, q(src).face(f).area * cof(e, q(src).face(f).normal)]));
    must(await K.transformEntities(s, { entityIds: q(s).faceIds(), matrix: T(e) }, { bend: 'fold', imprint: false }), 'stretch');
    for (const f of flat) { const got = q(s).massProperties({ faceIds: [f] }).area; worst = Math.max(worst, Math.abs(got - calc.get(f)) / got); } }
  out.flatAreaInStretch_worstRelativeError = worst;
  // curved wall in a stretched copy, from triangles at a stated deviation
  const wall = q(cyl).faceIds().find((f) => !q(cyl).face(f).flat); const s = cyl.clone(); const e2 = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  must(await K.transformEntities(s, { entityIds: q(s).faceIds(), matrix: T(e2) }, { bend: 'fold', imprint: false }), 'stretch2');
  const exact = q(s).massProperties({ faceIds: [wall] }).area; out.curved = { exact };
  for (const dev of [undefined, 1e-3, 1e-4]) { const t = q(cyl).faceTriangles(wall, dev); let a = 0;
    for (let i = 0; i < t.length; i += 9) { const p = [0, 3, 6].map((k) => [t[i + k] * 2, t[i + k + 1], t[i + k + 2]]); const u = p[1].map((v, k) => v - p[0][k]), w = p[2].map((v, k) => v - p[0][k]);
      a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }
    out.curved[`deviation ${dev ?? 'default'}`] = { triangles: t.length / 9, relativeError: +(Math.abs(a - exact) / exact).toExponential(2) }; }
  const cp = q(cyl).massProperties(); out.cylinder = { volume: cp.volume, want: 2 * Math.PI, wall: q(cyl).massProperties({ faceIds: [wall] }).area, wantWall: 4 * Math.PI }; }
{ // cost: one definition of 2,400 flat faces, and 20,000 faces in 50 definitions of 400
  const time = (f) => { const r = []; for (let i = 0; i < 7; i++) { const t = performance.now(); f(); r.push(performance.now() - t); } r.sort((a, b) => a - b); return +r[3].toFixed(1); };
  const big = new K.Model(); for (let i = 0; i < 400; i++) await box(big, (i % 20) * 3, Math.floor(i / 20) * 3, 2, 2, 2);
  const measure = (m) => { const Q = q(m), mp = Q.massProperties(); const areas = new Map(); for (const f of Q.faceIds()) areas.set(f, Q.face(f).area ?? Q.massProperties({ faceIds: [f] }).area); return { v: mp.volume, areas }; };
  out.big = { faces: q(big).faceIds().length, massProperties: time(() => q(big).massProperties()), faceRecords: time(() => { for (const f of q(big).faceIds()) q(big).face(f).area; }), oneFaceByMassProperties: time(() => q(big).massProperties({ faceIds: [q(big).faceIds()[7]] })), all: time(() => measure(big)), first: 0 };
  const small = new K.Model(); for (let i = 0; i < 67; i++) await box(small, i * 3, 0, 2, 2, 2);
  out.small = { faces: q(small).faceIds().length, all: time(() => measure(small)) };
  // a schedule over 2,000 instances from kept measures: 50 definitions, 6 materials each, plus nested path of depth 3
  const defs = Array.from({ length: 50 }, (_, d) => ({ volume: d, bare: 10, by: new Map(Array.from({ length: 6 }, (_, k) => [`m${(d + k) % 20}`, k + 1])) }));
  const insts = Array.from({ length: 2000 }, (_, i) => ({ def: i % 50, s: 1 + (i % 3), tags: [`t${i % 7}`], mat: `m${i % 20}` }));
  out.schedule2000 = time(() => { const t = new Map(); for (const i of insts) { const d = defs[i.def], a = i.s * i.s; for (const [k, v] of d.by) t.set(k, (t.get(k) ?? 0) + v * a); t.set(i.mat, (t.get(i.mat) ?? 0) + d.bare * a); } return t; }); }
console.log(JSON.stringify(out, null, 1));
