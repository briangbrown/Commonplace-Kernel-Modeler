// A section cut over plain read-model records (D003's ReadModel shape). No kernel call in cut().
export const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a); return [a[0]/l, a[1]/l, a[2]/l]; };
/** The read model of a kernel model, as plain records. */
export function readModel(m) {
  const q = K.query(m), fr = K.tessellate(m).frame({ curvature: false, faceDebug: false });
  const tri = new Map(fr.faces.map((f) => [f.face.id, f])), pts = new Map(fr.edges.map((e) => [e.edge?.id ?? e.id ?? e.edgeId, e.points]));
  const faces = new Map(), edges = new Map(), bodies = new Map();
  const vpos = new Map(q.vertexIds().map((v) => [v, q.position(v)]));
  for (const id of q.edgeIds()) { const e = q.edge(id); let p = e.curve === 'line' && e.start ? Float64Array.from([...vpos.get(e.start), ...vpos.get(e.end)]) : Float64Array.from(q.edgePolyline(id).flat()); edges.set(id, { points: p, start: e.start, end: e.end, faces: e.faceIds, wire: e.wire }); }
  for (const b of q.bodies()) { bodies.set(b.id, { closed: b.closed, faces: b.faceIds }); for (const f of b.faceIds) { const F = q.face(f), T = tri.get(f); const box = [1/0,1/0,1/0,-1/0,-1/0,-1/0]; const P = T.positions, n = T.triangleVertexCount*3; for (let i = 0; i < n; i++) { const a = i%3; if (P[i] < box[a]) box[a] = P[i]; if (P[i] > box[a+3]) box[a+3] = P[i]; }
    faces.set(f, { body: b.id, edges: F.edgeIds, flat: F.flat, normal: F.normal, positions: P.slice(0, n), normals: T.normals.slice(0, n), box }); } }
  return { faces, edges, bodies };
}
const NEAR = 5e-3;
/** Once per face and version: display corners joined where they coincide, and which way the triangles wind. */
function weld(f) { const P = f.positions, N = f.normals, m = new Map(), xyz = [], index = new Int32Array(P.length/3); let g = 0; for (let i = 0; i < P.length; i += 3) { const k = Math.round(P[i]*1e5)+','+Math.round(P[i+1]*1e5)+','+Math.round(P[i+2]*1e5); let v = m.get(k); if (v === undefined) { v = m.size; m.set(k, v); xyz.push(P[i], P[i+1], P[i+2]); } index[i/3] = v; }
  const keep = []; for (let t = 0; t < index.length; t += 3) if (index[t] !== index[t+1] && index[t+1] !== index[t+2] && index[t] !== index[t+2]) keep.push(index[t], index[t+1], index[t+2]);
  for (let q = 0; q < P.length; q += 9) { const c = cross([P[q+3]-P[q],P[q+4]-P[q+1],P[q+5]-P[q+2]],[P[q+6]-P[q],P[q+7]-P[q+1],P[q+8]-P[q+2]]); g += c[0]*N[q]+c[1]*N[q+1]+c[2]*N[q+2]; }
  return f.weld = { index: Int32Array.from(keep), xyz: Float64Array.from(xyz), count: m.size, flip: g < 0 }; }
const EPS = 1e-6;   // a point this close to the plane is on it, and counts as kept
/** plane: { n, w }: what lies at dot(n, p) > w is cut away. Returns directed loops per body, solid on the left seen from +n. */
export function cut(rm, plane, stat = {}) {
  const { n, w } = plane, side = (x, y, z) => n[0]*x + n[1]*y + n[2]*z - w > EPS;
  const an = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
  const crossing = new Map();        // edge -> crossings, each { id, p }
  const ofEdge = (id) => { let c = crossing.get(id); if (c) return c; c = []; crossing.set(id, c); const P = rm.edges.get(id).points; let s = side(P[0], P[1], P[2]);
    for (let i = 3; i < P.length; i += 3) { const t = side(P[i], P[i+1], P[i+2]); if (t !== s) { const d0 = n[0]*P[i-3]+n[1]*P[i-2]+n[2]*P[i-1]-w, d1 = n[0]*P[i]+n[1]*P[i+1]+n[2]*P[i+2]-w, k = Math.min(1, Math.max(0, d0/(d0-d1))); c.push({ id: id + ':' + i, p: [P[i-3]+k*(P[i]-P[i-3]), P[i-2]+k*(P[i+1]-P[i-2]), P[i-1]+k*(P[i+2]-P[i-1])] }); s = t; } } return c; };
  const links = new Map();           // body -> Map(node id -> [{ to, path }])
  const out = { loops: [], open: 0, faces: 0 };
  const add = (body, a, b, path) => { let L = links.get(body); if (!L) links.set(body, L = new Map()); let x = L.get(a.id); if (!x) L.set(a.id, x = []); x.push({ to: b, path, from: a }); };
  for (const [id, f] of rm.faces) {
    const b = f.box, c = n[0]*(b[0]+b[3])/2 + n[1]*(b[1]+b[4])/2 + n[2]*(b[2]+b[5])/2 - w, h = (an[0]*(b[3]-b[0]) + an[1]*(b[4]-b[1]) + an[2]*(b[5]-b[2]))/2;
    if (Math.abs(c) > h + 1e-5) continue;
    if (f.flat) {
      const xs = []; for (const e of f.edges) xs.push(...ofEdge(e)); if (xs.length < 2) continue; out.faces++;
      const d = cross(n, f.normal);  // solid lies on the left of d, seen from +n
      xs.sort((u, v) => dot(u.p, d) - dot(v.p, d)); if (xs.length % 2) { out.open++; continue; }
      for (let i = 0; i < xs.length; i += 2) add(f.body, xs[i], xs[i+1], [xs[i].p, xs[i+1].p]);
    } else {
      const P = f.positions, W = f.weld ?? weld(f), V = W.count; let any = false; const segs = new Map(), sd = new Int8Array(V), ds = new Float64Array(V), X = W.xyz;
      for (let i = 0; i < V; i++) { const d = n[0]*X[i*3]+n[1]*X[i*3+1]+n[2]*X[i*3+2]-w; ds[i] = d; sd[i] = d > EPS ? 1 : 0; }
      const at = (i, j) => { if (i > j) [i, j] = [j, i]; const k = Math.min(1, Math.max(0, ds[i]/(ds[i]-ds[j]))); return [X[i*3]+k*(X[j*3]-X[i*3]), X[i*3+1]+k*(X[j*3+1]-X[i*3+1]), X[i*3+2]+k*(X[j*3+2]-X[i*3+2])]; };
      const I = W.index;
      for (let t = 0; t < I.length; t += 3) { const s0 = sd[I[t]], s1 = sd[I[t+1]], s2 = sd[I[t+2]], m = s0+s1+s2; if (m === 0 || m === 3) continue; const odd = s0 === s1 ? 2 : s0 === s2 ? 1 : 0, o = I[t+odd], a = I[t+(odd+1)%3], z = I[t+(odd+2)%3];
        let ka = o < a ? o*V+a : a*V+o, kb = o < z ? o*V+z : z*V+o, A = a, B = z; if ((m === 1) === W.flip) { [ka, kb] = [kb, ka]; [A, B] = [B, A]; } segs.set(ka, { kb, o, A, B }); any = true; }
      if (!any) continue; out.faces++;
      const heads = new Set(); for (const s of segs.values()) heads.add(s.kb); const ends = []; for (const e of f.edges) ends.push(...ofEdge(e));
      const near = (p) => { let best = null, bd = NEAR; for (const c of ends) { const d = len(sub(c.p, p)); if (d < bd) { bd = d; best = c; } } if (best && bd > (stat.gap ?? 0)) stat.gap = bd; return best; };
      const seen = new Set(); for (const k0 of segs.keys()) { if (heads.has(k0)) continue; const path = []; let k = k0, s = segs.get(k); path.push(at(s.o, s.A)); while (s && !seen.has(k)) { seen.add(k); path.push(at(s.o, s.B)); k = s.kb; s = segs.get(k); } const a = near(path[0]), z = near(path[path.length-1]); if (!a || !z) { out.open++; stat.miss = [path[0], path.at(-1), ends.map((e) => e.p)]; continue; } path[0] = a.p; path[path.length-1] = z.p; add(f.body, a, z, path); }
      for (const k0 of segs.keys()) { if (seen.has(k0)) continue; const path = []; let k = k0, s = segs.get(k); while (s && !seen.has(k)) { seen.add(k); path.push(at(s.o, s.A)); k = s.kb; s = segs.get(k); } if (k === k0) out.loops.push({ body: f.body, points: path }); else out.open++; }
    }
  }
  for (const [body, L] of links) for (const [start, list] of L) while (list.length) { const pts = []; let e = list.pop(), ok = false; const first = e.from.id; for (;;) { for (let i = 0; i < e.path.length - 1; i++) pts.push(e.path[i]); if (e.to.id === first) { ok = true; break; } const nx = L.get(e.to.id); if (!nx || !nx.length) break; e = nx.pop(); } if (ok) out.loops.push({ body, points: pts }); else out.open++; }
  return out;
}
export function area(res, n) { let a = 0; for (const l of res.loops) { const o = l.points[0]; let s = [0,0,0]; for (let i = 1; i + 1 < l.points.length; i++) { const c = cross(sub(l.points[i], o), sub(l.points[i+1], o)); s = [s[0]+c[0], s[1]+c[1], s[2]+c[2]]; } a += dot(s, n)/2; } return a; }
/** The kernel's own cut: subtract a large box that covers the removed side, and add up the faces in the plane. */
export async function kernelCut(m, plane, exactOnly = false) {
  const n = unit(plane.n), u = unit(Math.abs(n[2]) < .9 ? cross([0,0,1], n) : cross([1,0,0], n)), v = cross(n, u), S = 60, o = n.map((c) => c*plane.w);
  const corner = (a, b) => [0,1,2].map((i) => o[i] + a*S*u[i] + b*S*v[i]);
  const half = new K.Model(); const h = await K.draw.cuboid(half, { base: { kind: 'rectangle', corners: [corner(-1,-1), corner(1,-1), corner(1,1), corner(-1,1)] }, height: S }); if (!h.ok) throw new Error(h.error.message);
  const t = performance.now(), c = m.clone(), r = await K.subtract(c, { other: half }, exactOnly ? { exactOnly: true } : {}), ms = performance.now() - t; if (!r.ok) return { ms, refused: r.error.code };
  const q = K.query(c); let a = 0; for (const f of q.faceIds()) { const F = q.face(f); if (!F.flat || Math.abs(Math.abs(dot(F.normal, n)) - 1) > 1e-9) continue; if (Math.abs(dot(q.position(F.outline[0]), n) - plane.w) < 1e-6) a += F.area; }
  return { ms, area: a, engine: r.value.engine, faceted: r.value.faceted, closed: q.bodies().every((b) => b.closed) };
}
export { unit, cross, sub, dot, len };
