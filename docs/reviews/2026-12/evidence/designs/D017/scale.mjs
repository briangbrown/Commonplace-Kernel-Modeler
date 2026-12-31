import { K, readModel, cut, area, kernelCut, unit } from './slice.mjs';
import * as S from './shapes.mjs';
const { ShapeUtils, Vector2 } = await import(process.env.PLUMBLINE + '/node_modules/three/build/three.module.js');
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
// D007's recipe: 2,000 instances of definitions of about 100 faces (10% curved) and one of 2,400 faces.
const defs = []; let t0 = performance.now();
for (let d = 0; d < 8; d++) { const m = new K.Model(); for (let i = 0; i < 12; i++) await S.box(m, (i%4)*1.6, Math.floor(i/4)*1.6, 0, 1.2, .3 + .05*d, 2.7); for (let i = 0; i < 9; i++) await S.cyl(m, 7 + (i%3)*1.2, Math.floor(i/3)*1.2, 0, .3, 2.7); defs.push(m); }
const big = new K.Model(); for (let i = 0; i < 400; i++) await S.box(big, (i%20)*1.8, Math.floor(i/20)*1.8, 0, 1.2, 1.2, 1.2);
console.log('built', ((performance.now()-t0)/1000).toFixed(1), 's; faces', defs.map((m) => K.query(m).faceIds().length).join(','), K.query(big).faceIds().length);
const rms = defs.map(readModel), rbig = readModel(big); const curved = [...rms[0].faces.values()].filter((f) => !f.flat).length; console.log('curved faces in the first definition', curved, 'of', rms[0].faces.size);
function fill(res, n) { // triangulate: loops directed, outer positive
  let tris = 0; const u = unit(Math.abs(n[2]) < .9 ? [n[1], -n[0], 0] : [0, n[2], -n[1]]), v = [n[1]*u[2]-n[2]*u[1], n[2]*u[0]-n[0]*u[2], n[0]*u[1]-n[1]*u[0]];
  const by = new Map(); for (const l of res.loops) { let x = by.get(l.body); if (!x) by.set(l.body, x = []); x.push(l.points.map((p) => new Vector2(p[0]*u[0]+p[1]*u[1]+p[2]*u[2], p[0]*v[0]+p[1]*v[1]+p[2]*v[2]))); }
  for (const L of by.values()) { const o = [], h = []; for (const l of L) (ShapeUtils.area(l) > 0 ? o : h).push(l); for (const c of o) tris += ShapeUtils.triangulateShape(c, o.length === 1 ? h : []).length; } return tris; }
// a placement: rotation about Z and a shift; the plane is taken into the definition's frame
const planeIn = (p, a, x, y, z) => { const c = Math.cos(a), s = Math.sin(a), n = p.n; return { n: [c*n[0]+s*n[1], -s*n[0]+c*n[1], n[2]], w: p.w - (n[0]*x+n[1]*y+n[2]*z) }; };
let seed = 5; const rnd = () => (seed = (seed*1103515245+12345) % 2147483648) / 2147483648;
const cache = new Map(); let shared = false;
const inst = (count, levels) => Array.from({ length: count }, (_, i) => ({ id: i % 200, rm: rms[i % 8], a: rnd()*6.28, x: (i%50)*12, y: Math.floor((i%2500)/50)*8, z: (i % levels)*3 }));
function run(list, p) { let loops = 0, tris = 0, crossed = 0, open = 0, n = 0, tc = 0, tf = 0; for (const I of list) { if (I.z - p.w > 0 && p.n[2] > .99 || (p.n[2] > .99 && p.w - I.z > 2.8)) continue; const q = planeIn(p, I.a, I.x, I.y, I.z); let t = performance.now(); let r; const key = shared && I.id+':'+q.n.map((v) => Math.round(v*1e9)).join()+':'+Math.round(q.w*1e7); if (shared && (r = cache.get(key))) { crossed++; continue; } r = cut(I.rm, q); tc += performance.now()-t; if (shared) { cache.set(key, r); n++; } if (!r.loops.length) continue; crossed++; loops += r.loops.length; open += r.open; t = performance.now(); tris += fill(r, q.n); tf += performance.now()-t; } return { cuts: n, crossed, loops, open, tris, cutMs: tc, fillMs: tf }; }
for (const [name, list, p] of [
  ['House, plan of one of 4 levels', inst(2000, 4), { n: [0,0,1], w: 1.2 }], ['House, all 2,000 placements crossed', inst(2000, 1), { n: [0,0,1], w: 1.2 }], ['House, upright through the middle', inst(2000, 4), { n: [0,1,0], w: 100.3 }],
  ['Building, plan of one of 8 levels', inst(20000, 8), { n: [0,0,1], w: 1.2 }] ]) { for (shared of [false, true]) { const R = []; for (let k = 0; k < 9; k++) { cache.clear(); R.push(run(list, p)); } const r = R[0]; console.log((name + (shared ? ', copies share' : '')).padEnd(54), JSON.stringify({ cuts: r.cuts, crossed: r.crossed, loops: r.loops, open: r.open, triangles: r.tris, firstMs: +(r.cutMs+r.fillMs).toFixed(1), cutMs: +med(R.map((x) => x.cutMs)).toFixed(1), fillMs: +med(R.map((x) => x.fillMs)).toFixed(1) })); } }
{ const R = []; let r; for (let k = 0; k < 9; k++) { const t = performance.now(); r = cut(rbig, { n: [0,0,1], w: .6 }); fill(r, [0,0,1]); R.push(performance.now()-t); } console.log('one definition of 2,400 faces, all 400 boxes cut', r.loops.length, 'loops', med(R).toFixed(1), 'ms'); }
{ const p = planeIn({ n: [0,0,1], w: 1.2 }, .3, 0, 0, 0); const mm = new K.Model(); for (let i = 0; i < 100; i++) await S.box(mm, (i%10)*1.8, Math.floor(i/10)*1.8, 0, 1.2, 1.2, 2.4);
  for (const [name, m, w] of [['100 faces (12 boxes, 9 cylinders)', defs[0], 1.2], ['600 faces (100 boxes)', mm, 1.2], ['2,400 faces (400 boxes)', big, .6]]) { const T = []; let k; for (let i = 0; i < (name[0] === '1' ? 5 : 2); i++) { k = await kernelCut(m, { n: [0,0,1], w }, true); T.push(k.ms); } const o = area(cut(readModel(m), { n: [0,0,1], w }), [0,0,1]); console.log('kernel subtract,', name.padEnd(36), k.refused ?? k.engine, med(T).toFixed(0), 'ms; area', k.area?.toFixed(3), 'ours', o.toFixed(3)); } }
