// A two-level bounding-volume hierarchy: one tree per definition (triangles, and one for vertices), one tree over instances.
// Synthetic triangles of plain boxes, in definition coordinates; instances are translations on a grid.
// usage: node index.mjs <definitions> <boxes per definition> <instances> <rays> <label>
const [nDefs, nBoxes, nInst, nRays, label] = [+process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], process.argv[6]];
const FT = 0.3048;
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
// one definition: boxes of 4 ft on a 6 ft grid, 12 triangles and 8 vertices each
function makeDef(boxes) {
  const side = Math.ceil(Math.sqrt(boxes)), tri = new Float64Array(boxes * 12 * 9), pts = new Float64Array(boxes * 8 * 3);
  const F = [[0,1,2,0,2,3],[4,6,5,4,7,6],[0,4,5,0,5,1],[1,5,6,1,6,2],[2,6,7,2,7,3],[3,7,4,3,4,0]];
  let o = 0, p = 0;
  for (let i = 0; i < boxes; i++) {
    const x = (i % side) * 6 * FT, y = Math.floor(i / side) * 6 * FT, s = 4 * FT;
    const c = [[x,y,0],[x+s,y,0],[x+s,y+s,0],[x,y+s,0],[x,y,s],[x+s,y,s],[x+s,y+s,s],[x,y+s,s]];
    for (const v of c) { pts[p++] = v[0]; pts[p++] = v[1]; pts[p++] = v[2]; }
    for (const f of F) for (const k of f) { tri[o++] = c[k][0]; tri[o++] = c[k][1]; tri[o++] = c[k][2]; }
  }
  return { tri, pts, extent: side * 6 * FT };
}
// generic tree over n primitives whose boxes are given by box(i, out6)
function build(n, box, leaf = 8) {
  const pb = new Float64Array(n * 6), cen = new Float64Array(n * 3), idx = new Int32Array(n), b = new Float64Array(6);
  for (let i = 0; i < n; i++) { box(i, b); pb.set(b, i * 6); idx[i] = i; for (let a = 0; a < 3; a++) cen[i * 3 + a] = (b[a] + b[a + 3]) / 2; }
  const nb = [], nl = [], nr = [], ns = [], nc = [];
  const make = (s, e) => {
    const id = nl.length; nl.push(-1); nr.push(-1); ns.push(s); nc.push(e - s);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], cmn = [Infinity, Infinity, Infinity], cmx = [-Infinity, -Infinity, -Infinity];
    for (let k = s; k < e; k++) { const i = idx[k]; for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], pb[i * 6 + a]); mx[a] = Math.max(mx[a], pb[i * 6 + 3 + a]); cmn[a] = Math.min(cmn[a], cen[i * 3 + a]); cmx[a] = Math.max(cmx[a], cen[i * 3 + a]); } }
    nb.push(...mn, ...mx);
    if (e - s <= leaf) return id;
    let ax = 0; for (let a = 1; a < 3; a++) if (cmx[a] - cmn[a] > cmx[ax] - cmn[ax]) ax = a;
    if (cmx[ax] - cmn[ax] === 0) return id;
    const sub = Array.from(idx.subarray(s, e)).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); idx.set(sub, s);
    const m = (s + e) >> 1;
    nc[id] = 0; nl[id] = make(s, m); nr[id] = make(m, e);
    return id;
  };
  make(0, n);
  return { box: Float64Array.from(nb), left: Int32Array.from(nl), right: Int32Array.from(nr), start: Int32Array.from(ns), count: Int32Array.from(nc), idx,
    bytes: nb.length * 8 + nl.length * 16 + idx.byteLength };
}
const hitBox = (B, n, o, inv, tmax) => { let t0 = 0, t1 = tmax; for (let a = 0; a < 3; a++) { let x = (B[n * 6 + a] - o[a]) * inv[a], y = (B[n * 6 + 3 + a] - o[a]) * inv[a]; if (x > y) { const t = x; x = y; y = t; } if (x > t0) t0 = x; if (y < t1) t1 = y; if (t0 > t1) return false; } return true; };
function hitTri(T, i, o, d) {
  const j = i * 9, e1x = T[j+3]-T[j], e1y = T[j+4]-T[j+1], e1z = T[j+5]-T[j+2], e2x = T[j+6]-T[j], e2y = T[j+7]-T[j+1], e2z = T[j+8]-T[j+2];
  const px = d[1]*e2z - d[2]*e2y, py = d[2]*e2x - d[0]*e2z, pz = d[0]*e2y - d[1]*e2x, det = e1x*px + e1y*py + e1z*pz;
  if (Math.abs(det) < 1e-14) return Infinity;
  const f = 1 / det, sx = o[0]-T[j], sy = o[1]-T[j+1], sz = o[2]-T[j+2], u = f * (sx*px + sy*py + sz*pz);
  if (u < 0 || u > 1) return Infinity;
  const qx = sy*e1z - sz*e1y, qy = sz*e1x - sx*e1z, qz = sx*e1y - sy*e1x, v = f * (d[0]*qx + d[1]*qy + d[2]*qz);
  if (v < 0 || u + v > 1) return Infinity;
  const t = f * (e2x*qx + e2y*qy + e2z*qz);
  return t > 1e-9 ? t : Infinity;
}
const def = makeDef(nBoxes), nTri = def.tri.length / 9, nPts = def.pts.length / 3;
const triBox = (i, b) => { for (let a = 0; a < 3; a++) { const x = def.tri[i*9+a], y = def.tri[i*9+3+a], z = def.tri[i*9+6+a]; b[a] = Math.min(x, y, z); b[a+3] = Math.max(x, y, z); } };
const ptBox = (i, b) => { for (let a = 0; a < 3; a++) b[a] = b[a+3] = def.pts[i*3+a]; };
const tb = [], pbt = []; let triTree, ptTree;
for (let k = 0; k < 7; k++) { let a = performance.now(); triTree = build(nTri, triBox); tb.push(performance.now() - a); a = performance.now(); ptTree = build(nPts, ptBox); pbt.push(performance.now() - a); }
// instances: translations on a grid, each naming one of nDefs definitions (all with the same content)
const g = Math.ceil(Math.sqrt(nInst)), pitch = def.extent + 2, T = new Float64Array(nInst * 3);
for (let i = 0; i < nInst; i++) { T[i*3] = (i % g) * pitch; T[i*3+1] = Math.floor(i / g) * pitch; T[i*3+2] = 0; }
const root = triTree.box, instBox = (i, b) => { for (let a = 0; a < 3; a++) { b[a] = root[a] + T[i*3+a]; b[a+3] = root[a+3] + T[i*3+a]; } };
const ib = []; let top;
for (let k = 0; k < 7; k++) { const a = performance.now(); top = build(nInst, instBox, 4); ib.push(performance.now() - a); }
// picks
const pickBrute = (o, d) => { let best = Infinity, bi = -1, bt = -1; const lo = [0,0,0]; for (let i = 0; i < nInst; i++) { for (let a = 0; a < 3; a++) lo[a] = o[a] - T[i*3+a]; for (let t = 0; t < nTri; t++) { const h = hitTri(def.tri, t, lo, d); if (h < best) { best = h; bi = i; bt = t; } } } return { t: best, inst: bi, tri: bt }; };
const walk = (tree, o, inv, tmax, visit) => { const st = [0]; while (st.length) { const n = st.pop(); if (!hitBox(tree.box, n, o, inv, tmax())) continue; if (tree.count[n]) { for (let k = tree.start[n], e = k + tree.count[n]; k < e; k++) visit(tree.idx[k]); } else { st.push(tree.left[n], tree.right[n]); } } };
const pickIndex = (o, d) => { let best = Infinity, bi = -1, bt = -1; const inv = [1/d[0], 1/d[1], 1/d[2]], lo = [0,0,0]; walk(top, o, inv, () => best, (i) => { for (let a = 0; a < 3; a++) lo[a] = o[a] - T[i*3+a]; walk(triTree, lo, inv, () => best, (t) => { const h = hitTri(def.tri, t, lo, d); if (h < best) { best = h; bi = i; bt = t; } }); }); return { t: best, inst: bi, tri: bt }; };
// snap candidates: vertices within a cone of half-angle A about the ray (12 px of an 860 px, 45 degree view)
const tanA = Math.tan((12 / 860) * (45 * Math.PI / 180));
const nearBrute = (o, d) => { let n = 0, sum = 0; for (let i = 0; i < nInst; i++) for (let p = 0; p < nPts; p++) { const x = def.pts[p*3] + T[i*3] - o[0], y = def.pts[p*3+1] + T[i*3+1] - o[1], z = def.pts[p*3+2] + T[i*3+2] - o[2], t = x*d[0] + y*d[1] + z*d[2]; if (t <= 0) continue; const q = x*x + y*y + z*z - t*t; if (q <= (tanA * t) ** 2) { n++; sum += i * 131 + p; } } return { n, sum }; };
const coneBox = (B, n, o, d) => { const cx = (B[n*6] + B[n*6+3]) / 2 - o[0], cy = (B[n*6+1] + B[n*6+4]) / 2 - o[1], cz = (B[n*6+2] + B[n*6+5]) / 2 - o[2], R = Math.hypot(B[n*6+3] - B[n*6], B[n*6+4] - B[n*6+1], B[n*6+5] - B[n*6+2]) / 2, t = cx*d[0] + cy*d[1] + cz*d[2]; if (t + R < 0) return false; const q = Math.sqrt(Math.max(0, cx*cx + cy*cy + cz*cz - t*t)); return q <= R + tanA * (t + R) * 1.0001 + 1e-9; };
const walkCone = (tree, o, d, visit) => { const st = [0]; while (st.length) { const n = st.pop(); if (!coneBox(tree.box, n, o, d)) continue; if (tree.count[n]) { for (let k = tree.start[n], e = k + tree.count[n]; k < e; k++) visit(tree.idx[k]); } else st.push(tree.left[n], tree.right[n]); } };
const nearIndex = (o, d) => { let n = 0, sum = 0; const lo = [0,0,0]; walkCone(top, o, d, (i) => { for (let a = 0; a < 3; a++) lo[a] = o[a] - T[i*3+a]; walkCone(ptTree, lo, d, (p) => { const x = def.pts[p*3] - lo[0], y = def.pts[p*3+1] - lo[1], z = def.pts[p*3+2] - lo[2], t = x*d[0] + y*d[1] + z*d[2]; if (t <= 0) return; const q = x*x + y*y + z*z - t*t; if (q <= (tanA * t) ** 2) { n++; sum += i * 131 + p; } }); }); return { n, sum }; };
const W = g * pitch, eye = [W / 2, W / 2 - 60, 30];
const rays = []; for (let k = 0; k < nRays; k++) { const tx = W / 2 + (rnd() - 0.5) * 400, ty = W / 2 + rnd() * 400, tz = rnd() * 2, v = [tx - eye[0], ty - eye[1], tz - eye[2]], l = Math.hypot(...v); rays.push(v.map((c) => c / l)); }
for (const d of rays.slice(0, 20)) { pickIndex(eye, d); nearIndex(eye, d); }
let samePick = 0, sameNear = 0, hits = 0, cand = 0; const tB = [], tI = [], nB = [], nI = [];
for (const d of rays) {
  let a = performance.now(); const i1 = pickIndex(eye, d); tI.push(performance.now() - a);
  a = performance.now(); const b1 = pickBrute(eye, d); tB.push(performance.now() - a);
  if (i1.inst === b1.inst && Math.abs(i1.t - b1.t) < 1e-9 || (i1.t === Infinity && b1.t === Infinity)) samePick++; if (b1.t < Infinity) hits++;
  a = performance.now(); const i2 = nearIndex(eye, d); nI.push(performance.now() - a);
  a = performance.now(); const b2 = nearBrute(eye, d); nB.push(performance.now() - a);
  if (i2.n === b2.n && i2.sum === b2.sum) sameNear++; cand += b2.n;
}
console.log(JSON.stringify({ label, definitions: nDefs, facesPerDefinition: nBoxes * 6, trianglesPerDefinition: nTri, instances: nInst, placedTriangles: nTri * nInst,
  buildTriangleTreeMs: +med(tb).toFixed(2), buildVertexTreeMs: +med(pbt).toFixed(2), buildInstanceTreeMs: +med(ib).toFixed(2),
  treeBytesPerDefinition: triTree.bytes + ptTree.bytes, instanceTreeBytes: top.bytes,
  rays: nRays, raysThatHit: hits, pickSame: samePick, pickBruteMs: +med(tB).toFixed(2), pickIndexMs: +med(tI).toFixed(4), pickIndexMaxMs: +Math.max(...tI).toFixed(3),
  nearSame: sameNear, meanCandidates: +(cand / nRays).toFixed(1), nearBruteMs: +med(nB).toFixed(2), nearIndexMs: +med(nI).toFixed(4), nearIndexMaxMs: +Math.max(...nI).toFixed(3) }, null, 1));
