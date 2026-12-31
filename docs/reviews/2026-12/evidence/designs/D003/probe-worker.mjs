// Can the kernel run in a worker thread, and what does a read model cost to build, patch, copy and pick against?
// Node 22 worker_threads stands in for a browser worker: same structured-clone copy between threads, no DOM.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
const FT = 0.3048;
const N = +(process.env.BOXES || 400);          // 400 boxes = 2,400 faces in one model
const ms = (t) => +(performance.now() - t).toFixed(2);

if (!isMainThread) {
  const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
  let t = performance.now();
  await K.loadKernel({ writer: 'wprobe' });
  const loadMs = ms(t);
  const model = new K.Model(), q = K.query(model), tess = K.tessellate(model);
  const side = Math.ceil(Math.sqrt(N));
  t = performance.now();
  for (let i = 0; i < N; i++) {
    const x = (i % side) * 6 * FT, y = Math.floor(i / side) * 6 * FT;
    const r = await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 4 * FT, y, 0], [x + 4 * FT, y + 4 * FT, 0], [x, y + 4 * FT, 0]] }, height: (3 + (i % 5)) * FT });
    if (!r.ok) throw new Error(r.error.code);
  }
  const CYL = +(process.env.CYLINDERS || 20);
  for (let i = 0; i < CYL; i++) {
    const c = await K.draw.circle(model, { center: [(i * 6 + 2) * FT, -8 * FT, 0], radius: 2 * FT, normal: [0, 0, 1] });
    if (!c.ok || !c.created.faces.length) throw new Error('circle ' + c.error?.code);
    const p = await K.offset(model, { mode: 'push', faceIds: [c.created.faces[0]], distance: 5 * FT });
    if (!p.ok) throw new Error('cylinder ' + p.error?.code);
  }
  const buildMs = ms(t);
  /** Plain records for the named faces and edges: what the client draws, picks and snaps against. */
  const records = (frame, faceIds, edgeIds) => {
    const fset = new Set(faceIds), eset = new Set(edgeIds), verts = new Map();
    const faces = [], edges = [];
    for (const f of frame.faces) {
      if (!fset.has(f.face.id)) continue;
      const r = q.face(f.face.id);
      for (const v of r.outline) if (!verts.has(v)) verts.set(v, q.position(v));
      for (const h of r.holes) for (const v of h) if (!verts.has(v)) verts.set(v, q.position(v));
      faces.push({ id: r.id, flat: r.flat, surface: r.flat ? null : q.faceSurface(r.id), normal: r.normal, outline: r.outline, holes: r.holes, edgeIds: r.edgeIds, positions: f.positions, normals: f.normals });
    }
    for (const e of frame.edges) {
      if (!eset.has(e.id)) continue;
      const r = q.edge(e.id);
      edges.push({ id: e.id, start: r.start, end: r.end, curve: r.curve, faceIds: r.faceIds, soft: r.soft, points: e.points, def: r.curve === 'line' ? null : q.edgeCurve(e.id) });
    }
    return { faces, edges, vertices: [...verts] };
  };
  const bytes = (rec) => rec.faces.reduce((a, f) => a + f.positions.byteLength + f.normals.byteLength, 0) + rec.edges.reduce((a, e) => a + e.points.byteLength, 0);
  const opts = { curvature: false, faceDebug: false };
  t = performance.now(); const f0 = tess.frame(opts); const frame0Ms = ms(t);
  t = performance.now(); const full = records(f0, f0.reemittedFaces, f0.reemittedEdges); const tablesMs = ms(t);
  t = performance.now(); structuredClone(full); const cloneMs = ms(t);
  parentPort.postMessage({ type: 'ready', loadMs, buildMs, frame0Ms, tablesMs, cloneMs, counts: q.counts(), reemitted: [f0.reemittedFaces.length, f0.reemittedEdges.length], typedBytes: bytes(full), model: full });
  parentPort.on('message', async (msg) => {
    if (msg.type === 'push') {
      const t0 = performance.now();
      const r = await K.offset(model, { mode: 'push', faceIds: [msg.faceId], distance: msg.distance });
      const commitMs = ms(t0);
      let t1 = performance.now(); const f = tess.frame(opts); const frameMs = ms(t1);
      t1 = performance.now(); const patch = records(f, f.reemittedFaces, f.reemittedEdges); const patchMs = ms(t1);
      parentPort.postMessage({ type: 'pushed', ok: r.ok, code: r.error?.code, commitMs, frameMs, patchMs, removed: r.removed, reemitted: [f.reemittedFaces.length, f.reemittedEdges.length], typedBytes: bytes(patch), patch });
    } else if (msg.type === 'pick') {
      const t0 = performance.now();
      const hits = msg.rays.map(([o, d]) => q.pickFace(o, d));
      parentPort.postMessage({ type: 'picked', hits, perRayMs: +((performance.now() - t0) / msg.rays.length).toFixed(3) });
    } else if (msg.type === 'ping') parentPort.postMessage({ type: 'pong' });
  });
} else {
  const w = new Worker(fileURLToPath(import.meta.url));
  const next = (type) => new Promise((res) => { const h = (m) => { if (m.type === type) { w.off('message', h); res(m); } }; w.on('message', h); });
  const ready = await next('ready');
  const { model, ...readyInfo } = ready;
  console.log('worker ready', JSON.stringify(readyInfo));
  // The client's read model: maps by id.
  const faces = new Map(model.faces.map((f) => [f.id, f])), edges = new Map(model.edges.map((e) => [e.id, e])), verts = new Map(model.vertices);
  // round trip of an empty message
  let t = performance.now(); w.postMessage({ type: 'ping' }); await next('pong'); console.log('empty round trip ms', ms(t));
  // A pick on the client: nearest triangle hit over the display triangles, then the exact point on the face's plane.
  const pickClient = (o, d) => {
    let best = null;
    for (const f of faces.values()) {
      const p = f.positions;
      for (let i = 0; i < p.length; i += 9) {
        const ax = p[i], ay = p[i + 1], az = p[i + 2], e1x = p[i + 3] - ax, e1y = p[i + 4] - ay, e1z = p[i + 5] - az, e2x = p[i + 6] - ax, e2y = p[i + 7] - ay, e2z = p[i + 8] - az;
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az;
        const u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-7 || u > 1 + 1e-7) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < -1e-7 || u + v > 1 + 1e-7) continue;
        const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (dist > 1e-9 && (!best || dist < best.dist)) best = { faceId: f.id, dist };
      }
    }
    if (!best) return null;
    const f = faces.get(best.faceId);
    if (f.flat && f.normal) {           // exact: the ray against the face's own plane, through an exact outline corner
      const a = verts.get(f.outline[0]), n = f.normal;
      const tt = ((a[0] - o[0]) * n[0] + (a[1] - o[1]) * n[1] + (a[2] - o[2]) * n[2]) / (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
      return { faceId: best.faceId, curved: false, point: [o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt] };
    }
    const rough = [o[0] + d[0] * best.dist, o[1] + d[1] * best.dist, o[2] + d[2] * best.dist];
    const s = f.surface;
    if (s && s.kind === 'cylinder') {    // exact: the ray against the cylinder, the root nearest the triangle hit
      const a = s.axis, w0 = [o[0] - s.origin[0], o[1] - s.origin[1], o[2] - s.origin[2]];
      const dd = d[0] * a[0] + d[1] * a[1] + d[2] * a[2], wd = w0[0] * a[0] + w0[1] * a[1] + w0[2] * a[2];
      const dp = [d[0] - dd * a[0], d[1] - dd * a[1], d[2] - dd * a[2]], wp = [w0[0] - wd * a[0], w0[1] - wd * a[1], w0[2] - wd * a[2]];
      const A = dp[0] ** 2 + dp[1] ** 2 + dp[2] ** 2, B = 2 * (dp[0] * wp[0] + dp[1] * wp[1] + dp[2] * wp[2]), C = wp[0] ** 2 + wp[1] ** 2 + wp[2] ** 2 - s.radius ** 2;
      const disc = B * B - 4 * A * C;
      if (A > 1e-18 && disc >= 0) {
        const r1 = (-B - Math.sqrt(disc)) / (2 * A), r2 = (-B + Math.sqrt(disc)) / (2 * A);
        const tt = Math.abs(r1 - best.dist) < Math.abs(r2 - best.dist) ? r1 : r2;
        return { faceId: best.faceId, rough, curved: true, point: [o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt] };
      }
    }
    return { faceId: best.faceId, rough, curved: !f.flat, point: rough };
  };
  // Rays from a camera-like point above the model toward seeded pseudo-random targets on the ground.
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const side = Math.ceil(Math.sqrt(N)) * 6 * FT;
  const rays = [];
  for (let i = 0; i < 500; i++) {
    const toCyl = i % 4 === 0;
    const o = [side * 0.5, -side * 0.6, side * 0.8], tgt = toCyl ? [rnd() * 20 * 6 * FT, (-10 + rnd() * 4) * FT, rnd() * 5 * FT] : [rnd() * side, rnd() * side, 0];
    const d = [tgt[0] - o[0], tgt[1] - o[1], tgt[2] - o[2]], len = Math.hypot(...d);
    rays.push([o, d.map((x) => x / len)]);
  }
  const compare = async (label) => {
    t = performance.now(); const mine = rays.map(([o, d]) => pickClient(o, d)); const clientPerRay = +((performance.now() - t) / rays.length).toFixed(3);
    w.postMessage({ type: 'pick', rays }); const { hits, perRayMs } = await next('picked');
    let same = 0, both = 0, onlyOne = 0, otherFace = 0, flatGap = 0, curvedGap = 0, curvedRough = 0, curvedHits = 0;
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    hits.forEach((h, i) => {
      const m = mine[i];
      if (!h && !m) { same++; return; }
      if (!h || !m) { onlyOne++; return; }
      both++;
      if (h.faceId !== m.faceId) { otherFace++; return; }
      same++;
      if (m.curved) { curvedHits++; curvedGap = Math.max(curvedGap, gap(h.point, m.point)); curvedRough = Math.max(curvedRough, gap(h.point, m.rough)); }
      else flatGap = Math.max(flatGap, gap(h.point, m.point));
    });
    console.log(label, JSON.stringify({ rays: rays.length, sameAnswer: same, hitBoth: both, hitOnlyOne: onlyOne, otherFace, curvedHits, maxGapFlatMeters: flatGap, maxGapCurvedFromSurfaceMeters: curvedGap, maxGapCurvedFromTrianglesMeters: curvedRough, clientPerRayMs: clientPerRay, kernelPerRayMs: perRayMs }));
  };
  await compare('picks before edit');
  // One push in the worker; the client applies the patch.
  const tops = [...faces.values()].filter((f) => f.flat && f.normal && f.normal[2] > 0.99 && f.outline.length === 4).slice(0, +(process.env.PUSHES || 9));
  const runs = [];
  for (const top of tops) {
    t = performance.now(); w.postMessage({ type: 'push', faceId: top.id, distance: 2 * FT }); const pushed = await next('pushed'); const roundTripMs = ms(t);
    const { patch, ...pushInfo } = pushed;
    t = performance.now();
    for (const id of pushInfo.removed.faces) faces.delete(id);
    for (const f of patch.faces) faces.set(f.id, f);
    for (const e of patch.edges) edges.set(e.id, e);
    for (const [id, p] of patch.vertices) verts.set(id, p);
    const applyMs = ms(t);
    const { removed, type, ...rest } = pushInfo;
    runs.push({ ...rest, roundTripMs, applyMs, overheadMs: +(roundTripMs - rest.commitMs).toFixed(2) });
  }
  const med = (k) => { const a = runs.slice(-5).map((r) => r[k]).sort((x, y) => x - y); return a[2]; };
  console.log('pushes', runs.length, 'first', JSON.stringify(runs[0]));
  console.log('median of the last five pushes', JSON.stringify({ commitMs: med('commitMs'), frameMs: med('frameMs'), patchMs: med('patchMs'), roundTripMs: med('roundTripMs'), overheadMs: med('overheadMs'), applyMs: med('applyMs'), reemitted: runs.at(-1).reemitted, typedBytes: runs.at(-1).typedBytes }));
  await compare('picks after edit');
  await w.terminate();
}
