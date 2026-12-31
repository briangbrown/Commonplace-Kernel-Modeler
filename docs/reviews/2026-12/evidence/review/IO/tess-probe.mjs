// How the triangles the app's STL export uses behave on curved solids:
//  - is the display frame (tessellate().frame()) watertight when welded the way the app writes it?
//  - how many facets does a circle get at building sizes, and how far is a facet from the true surface?
//  - does query.faceTriangles(id, maxDeviation) give a controllable, watertight alternative?
// Kernel 0.2.0 from the repository's node_modules, in plain Node. Run: node tess-probe.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies';
const K = await import(`${NM}/kernel/index.js`);
await K.loadKernel();
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what}: ${r?.error?.code} ${r?.error?.message}`); return r; };

/** Edge statistics of a triangle soup (flat xyz array, meters), welded at 0.0001 mm as the app's STL writer rounds. */
function soupStats(pos) {
    const key = (i) => `${+(pos[i] * 1000).toFixed(4)} ${+(pos[i + 1] * 1000).toFixed(4)} ${+(pos[i + 2] * 1000).toFixed(4)}`;
    const edges = new Map();
    let tris = 0, degenerate = 0, vol = 0;
    for (let i = 0; i + 8 < pos.length; i += 9) {
        tris++;
        const k = [key(i), key(i + 3), key(i + 6)];
        if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) { degenerate++; continue; }
        for (let j = 0; j < 3; j++) {
            const a = k[j], b = k[(j + 1) % 3], id = a < b ? `${a}|${b}` : `${b}|${a}`;
            const e = edges.get(id) || [0, 0];
            e[a < b ? 0 : 1]++; edges.set(id, e);
        }
        const p = [pos[i], pos[i + 1], pos[i + 2]], q = [pos[i + 3], pos[i + 4], pos[i + 5]], r = [pos[i + 6], pos[i + 7], pos[i + 8]];
        vol += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
    let open = 0, over = 0, flipped = 0;
    for (const [f, r] of edges.values()) { const n = f + r; if (n === 1) open++; else if (n > 2) over++; else if (f !== 1) flipped++; }
    return { triangles: tris, degenerate, openEdges: open, overSharedEdges: over, flippedPairs: flipped, volume: vol };
}
function frameSoup(model, options = { curvature: false, faceDebug: false }) {
    const frame = K.tessellate(model).frame(options);
    const out = [];
    for (const f of frame.faces) { const n = f.triangleVertexCount * 3; for (let i = 0; i < n; i++) out.push(f.positions[i]); }
    return { pos: out, frame };
}
function querySoup(model, dev) {
    const q = K.query(model), out = [];
    let missing = 0;
    for (const id of q.faceIds()) { const t = q.faceTriangles(id, dev); if (!t) { missing++; continue; } for (let i = 0; i < t.length; i++) out.push(t[i]); }
    return { pos: out, missing };
}
/** Facets round the first whole-circle (or longest curved) edge of the display frame, and their sagitta for radius r. */
function circleFacets(frame, r) {
    let best = 0;
    for (const e of frame.edges) if (e.curved) best = Math.max(best, e.points.length / 3 - 1);
    return best ? { facets: best, sagitta_mm: +(r * (1 - Math.cos(Math.PI / best)) * 1000).toFixed(4) } : null;
}

const report = { cylinders: [], shapes: [] };
const rot = (axis, deg, t = [0, 0, 0]) => {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    const m = axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0] : axis === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0];
    return { elements: [...m, t[0], t[1], t[2], 1] };
};
async function cylinder(r, h, center = [0, 0, 0]) {
    const m = new K.Model();
    const c = must(await K.draw.circle(m, { center, radius: r, normal: [0, 0, 1] }), 'circle');
    must(await K.offset(m, { mode: 'push', faceIds: [c.created.faces[0]], distance: h }), 'push');
    return m;
}

// 1. Lone cylinders from 50 mm to 50 m radius: facet count, sagitta, watertightness, volume error.
for (const r of [0.05, 0.5, 5, 50]) {
    const m = await cylinder(r, 2 * r);
    const { pos, frame } = frameSoup(m);
    const s = soupStats(pos), exact = Math.PI * r * r * 2 * r;
    const row = { radius_m: r, display: { ...circleFacets(frame, r), triangles: s.triangles, openEdges: s.openEdges, volumeError_pct: +((s.volume / exact - 1) * 100).toFixed(4) }, query: {} };
    for (const dev of [undefined, r * 1e-2, r * 1e-3, r * 1e-4]) {
        const q = querySoup(m, dev), qs = soupStats(q.pos);
        row.query[dev === undefined ? 'default' : `dev=${dev}`] = { triangles: qs.triangles, openEdges: qs.openEdges, missingFaces: q.missing, volumeError_pct: +((qs.volume / exact - 1) * 100).toFixed(5) };
    }
    report.cylinders.push(row);
}

// 2. Harder shapes.
const shapes = {
    async 'small boss (r 0.1 m) on a 20 m slab'() {
        const m = new K.Model();
        must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0]] }, height: 0.3 }), 'slab');
        const q = K.query(m), top = q.pickFace([10, 10, 5], [0, 0, -1]);
        const c = must(await K.draw.circle(m, { center: [10, 10, 0.3], radius: 0.1, normal: [0, 0, 1], hostFaceId: top.faceId }), 'circle');
        must(await K.offset(m, { mode: 'push', faceIds: [c.created.faces[0]], distance: 0.2 }), 'push');
        return m;
    },
    async 'arc wall: two-point arc closed by a chord, pushed 3 m'() {
        const m = new K.Model();
        must(await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [6, 0, 0], bulge: [3, 2, 0] }), 'arc');
        must(await K.draw.line(m, { points: [[6, 0, 0], [0, 0, 0]] }), 'chord');
        const f = K.query(m).faceIds();
        if (!f.length) throw new Error('no face');
        must(await K.offset(m, { mode: 'push', faceIds: [f[0]], distance: 3 }), 'push');
        return m;
    },
    async 'cylinder (r 0.5 m) cut by a plane tilted 30 degrees'() {
        const m = await cylinder(0.5, 3);
        const cutter = new K.Model();
        must(await K.draw.cuboid(cutter, { base: { kind: 'rectangle', corners: [[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]] }, height: 3 }), 'cutter');
        must(await K.move(cutter, { matrix: rot('x', 30, [0, 0, 2]) }), 'tilt');
        must(await K.subtract(m, { other: cutter }), 'subtract');
        return m;
    },
    async 'two cylinders crossing at right angles, united'() {
        const m = await cylinder(0.5, 3, [0, 0, -1.5]);
        const other = await cylinder(0.35, 3, [0, 0, -1.5]);
        must(await K.move(other, { matrix: rot('x', 90) }), 'turn');
        must(await K.unite(m, { other }), 'unite');
        return m;
    },
    async 'cone: a right triangle revolved 360 degrees'() {
        const m = new K.Model();
        const p = must(await K.draw.line(m, { points: [[0, 0, 0], [2, 0, 0], [0, 0, 3]], closed: true }), 'profile');
        must(await K.revolve(m, { profile: { kind: 'face', faceId: p.created.faces[0] }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }), 'revolve');
        return m;
    },
    async 'box with every edge rounded (fillet 0.1 m)'() {
        const m = new K.Model();
        must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0]] }, height: 1 }), 'box');
        const q = K.query(m);
        let done = 0;
        for (const id of q.edgeIds()) { if (q.kindOf(id) !== 'edge') continue; const r = await K.fillet(m, { edgeId: id, radius: 0.1 }); if (r.ok) done++; if (done >= 2) break; }
        if (!done) throw new Error('no edge could be rounded');
        return m;
    },
};
for (const [name, build] of Object.entries(shapes)) {
    try {
        const m = await build();
        const q = K.query(m), mp = q.massProperties();
        const kinds = {};
        for (const id of q.faceIds()) { const k = q.faceSurface(id)?.kind ?? 'none'; kinds[k] = (kinds[k] || 0) + 1; }
        const { pos } = frameSoup(m);
        const s = soupStats(pos);
        const row = {
            name, closed: q.bodies().map((b) => b.closed), problems: K.validate(m).problems.length, surfaces: kinds,
            display: { triangles: s.triangles, degenerate: s.degenerate, openEdges: s.openEdges, overSharedEdges: s.overSharedEdges, volumeError_pct: mp ? +((s.volume / mp.volume - 1) * 100).toFixed(4) : null },
            query: {},
        };
        for (const dev of [undefined, 1e-3, 1e-4]) {
            const qq = querySoup(m, dev), qs = soupStats(qq.pos);
            row.query[dev === undefined ? 'default' : `dev=${dev}`] = { triangles: qs.triangles, openEdges: qs.openEdges, missingFaces: qq.missing, volumeError_pct: mp ? +((qs.volume / mp.volume - 1) * 100).toFixed(5) : null };
        }
        report.shapes.push(row);
    } catch (e) { report.shapes.push({ name, failedToBuild: e.message }); }
}

fs.writeFileSync(`${HERE}/out-tess-probe.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
