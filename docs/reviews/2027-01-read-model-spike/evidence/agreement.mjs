// Test "Agreement" of D003-5: picking and snapping from the read model against the kernel.
//   node agreement.mjs [rays] [seed]
// Each shape stands in four placements. Rays and points are in the world. The page's side takes them into the definition and
// back, as pickWorld() in app.js does. It is held against the kernel's answer the same way, and against a copy of the model
// that the kernel itself moved or turned.
import { generator } from '../../../../tests/core/helpers.mjs';
import { K } from '../../../../vendor.js';
import { isApproximate, nearestOn, normalAt, onFace, pick, pointOn, snaps } from './pick.mjs';
import { build } from './read-model.mjs';
import { matrixOf, PLACEMENTS, SHAPES } from './shapes.mjs';

const [RAYS = 1000, SEED = 1] = process.argv.slice(2).map(Number);
const AIM = 2e-3; // how close to an edge the second set of rays passes, at most
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const along = (a, d, t) => a.map((v, k) => v + d[k] * t);
const unit = (a) => a.map((v) => v / Math.hypot(...a));
const place = (m, p, w = 1) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i] * w);
const within = (t) => Math.min(1, Math.max(0, t));

const any = (g) => unit([g.next() - 0.5, g.next() - 0.5, g.next() - 0.5]);
/** Aims at a point from somewhere around the model. */
function rayAt(g, target, size) {
    const d = any(g);
    return [along(target, d, -size * (1.5 + g.next())), d];
}
/** Rays at the whole box of a model, rays that pass its exact edges closely, and the same for the edges without an exact form. */
function raysOf(g, q, model, { min, max }) {
    const size = apart(min, max), ids = [...model.edges.keys()], isSampled = (id) => model.edges.get(id).curve.kind === 'sampled';
    const exact = ids.filter((id) => !isSampled(id)), sampled = ids.filter(isSampled), beside = (p) => rayAt(g, along(p, any(g), g.next() * AIM), size);
    return {
        box: Array.from({ length: RAYS }, () => rayAt(g, min.map((v, k) => v - 0.1 + g.next() * (max[k] - v + 0.2)), size)),
        edges: Array.from({ length: RAYS }, () => beside(pointOn(model, model.edges.get(g.pick(exact)), g.next()))),
        sampled: sampled.length ? Array.from({ length: RAYS }, () => beside(q.edgePointAt(g.pick(sampled), g.next()))) : [],
    };
}
/** How often two picks name the same face, or both nothing, and the largest distance between their points. */
class Tally {
    rays = 0; same = 0; apart = 0;
    add(mine, theirs, point = mine?.point) {
        this.rays++;
        if (mine?.face !== theirs?.faceId) return;
        this.same++;
        if (mine) this.apart = Math.max(this.apart, apart(point, theirs.point));
    }
}
/** Picks that name another face than the kernel, and how many of them the page would take for exact: by two rules. */
class Doubts {
    wrong = 0; surfaceExact = 0; unmarked = 0; marked = 0;
    add(model, o, d, mine, theirs) {
        const marked = isApproximate(model, o, d, mine);
        this.marked += marked;
        if (mine?.face === theirs?.faceId) return;
        this.wrong++; this.surfaceExact += !mine || mine.exact; this.unmarked += !marked;
    }
}
/** The largest of some distances. */
class Most { value = 0; n = 0; add(v) { this.n++; this.value = Math.max(this.value, v); } }

/** The normal at a hit: its direction against the kernel's, and on which side of the solid each of the two looks. */
function checkNormal(seen, q, f, { face, point, exact }) {
    const theirs = q.tangentPlane(face, point)?.normal, mine = normalAt(f, point);
    if (!theirs) return;
    seen[exact ? 'exact' : 'sampled'].add(Math.min(apart(mine, theirs), apart(mine, theirs.map((v) => -v))));
    const outside = (n) => q.classifyPointInBody(along(point, n, exact ? 1e-4 : 0.02)) === 'out'; // a display triangle is not on the surface
    seen.inward += !outside(mine); seen.kernelInward += !outside(theirs);
}
/** The nearest point of the nearest edge: on the kernel's edge, and no point beside it is nearer. */
function checkEdge(seen, q, model, o, d) {
    let best = null;
    for (const [id, e] of model.edges) {
        const near = nearestOn(model, e, o, d);
        if (near && (!best || near.gap < best.gap)) best = { id, kind: e.curve.kind, ...near };
    }
    seen[best.kind === 'line' ? 'line' : 'curve'].add(apart(best.point, q.edgePointAt(best.id, best.t)));
    const gap = (t) => { const p = q.edgePointAt(best.id, within(t)); return apart(p, along(o, d, Math.max(0, dot(p.map((v, k) => v - o[k]), d)))); };
    seen.notNearest += [0.3, 0.03, 1e-3, 1e-5].some((s) => Math.min(gap(best.t - s), gap(best.t + s)) < best.gap - 1e-9);
}
/** How far the display line of an edge without a closed form is from the kernel's edge, in the middle between its points. */
function strayOf(q, id, { points }) {
    const most = new Most();
    for (let i = 0; i + 5 < points.length; i += 3) {
        const p = [0, 1, 2].map((k) => (points[i + k] + points[i + 3 + k]) / 2), far = (t) => apart(q.edgePointAt(id, within(t)), p);
        let at = 0;
        for (let k = 1; k <= 256; k++) if (far(k / 256) < far(at)) at = k / 256;
        for (let step = 1 / 256; step > 1e-12; step /= 2) for (const t of [at - step, at + step]) if (far(t) < far(at)) at = within(t);
        most.add(far(at));
    }
    return most.value;
}
const snapOf = (q, { kind, id }) => (kind === 'endpoint' ? q.position(id) : kind === 'midpoint' ? q.edgePointAt(id, 0.5) : q.edgeCurve(id).center);

async function trial(name, draw, placement, matrix) {
    const local = new K.Model();
    await draw(K, local);
    const q = K.query(local), model = structuredClone(build(K, local)), g = generator(SEED), back = matrixOf(matrix).invert().elements;
    // what the kernel makes of the placement. It refuses a mirror
    const moved = local.clone(), r = await K.transformEntities(moved, { entityIds: K.query(moved).faceIds(), matrix: matrixOf(matrix) }, { bend: 'fold' });
    const qm = r.ok ? K.query(moved) : placement === 'in place' ? q : null;
    const t = { triangles: new Tally(), surfaces: new Tally(), nearTriangles: new Tally(), nearSurfaces: new Tally(), nearSampled: new Tally(), moved: new Tally() }, doubts = { box: new Doubts(), edges: new Doubts() };
    const normal = { exact: new Most(), sampled: new Most(), inward: 0, kernelInward: 0 }, edge = { line: new Most(), curve: new Most(), sampled: 0, notNearest: 0 }, trim = { points: 0, same: 0 }, snap = new Most();
    const rays = raysOf(g, q, model, q.bounds()), inWorld = ([o, d]) => { const from = place(matrix, o); return [from, unit(place(matrix, d, 0))]; };
    for (const [i, ray] of rays.box.entries()) {
        const [o, d] = inWorld(ray), lo = place(back, o), ld = unit(place(back, d, 0)), theirs = q.pickFace(lo, ld), mine = pick(model, lo, ld);
        t.triangles.add(pick(model, lo, ld, 'triangles'), theirs);
        t.surfaces.add(mine, theirs);
        doubts.box.add(model, lo, ld, mine, theirs);
        if (qm) t.moved.add(mine, qm.pickFace(o, d), mine && place(matrix, mine.point));
        if (i % 5 === 0) checkEdge(edge, q, model, lo, ld);
        if (!mine || mine.face !== theirs?.faceId) continue;
        const f = model.faces.get(mine.face);
        checkNormal(normal, q, f, mine);
        if (f.surface.kind !== 'plane') continue;
        const { origin } = f.surface, p = mine.point.map((v, k) => origin[k] + (v - origin[k]) * 2 * g.next()); // what Offset asks
        trim.points++; trim.same += (q.classifyPointOnFace(mine.face, p) === 'inside') === onFace(model, f, p);
    }
    for (const [near, ray] of [...rays.edges.map((r) => [t.nearSurfaces, r]), ...rays.sampled.map((r) => [t.nearSampled, r])]) {
        const [o, d] = inWorld(ray), lo = place(back, o), ld = unit(place(back, d, 0)), theirs = q.pickFace(lo, ld), mine = pick(model, lo, ld);
        if (near === t.nearSurfaces) t.nearTriangles.add(pick(model, lo, ld, 'triangles'), theirs);
        near.add(mine, theirs);
        doubts.edges.add(model, lo, ld, mine, theirs);
    }
    for (const [id, e] of model.edges) if (e.curve.kind === 'sampled') edge.sampled = Math.max(edge.sampled, strayOf(q, id, e));
    for (const s of snaps(model)) snap.add(qm ? apart(place(matrix, s.point), snapOf(qm, s)) : apart(s.point, snapOf(q, s)));
    return { name: `${name}, ${placement}`, t, doubts, refused: qm ? null : r.error.code, normal, edge, trim, snap };
}

const meters = (v) => (v < 1e-9 ? 'under 1e-9' : v.toExponential(1));
const HEAD = ['Shape', 'Same face: triangles', 'Same face: surfaces', 'Farthest', 'Same face beside edges: triangles', 'The same: surfaces', 'Beside edges without an exact form: surfaces', 'Another face in all three: picks, of them on an exact surface, of them not marked by isApproximate', 'Marked at the whole shape, beside edges', 'Moved by the kernel: same face, farthest', 'Snap points, farthest', 'On a line', 'On an arc or ellipse', 'Display line of any other edge', 'Not the nearest point', 'Normal, exact', 'Normal, sampled', 'Normal looks inward: read model, kernel', 'Point on a flat face'];
console.log(`| ${HEAD.join(' | ')} |\n|${' --- |'.repeat(HEAD.length)}`);
await K.loadKernel();
for (const [name, draw] of Object.entries(SHAPES))
    for (const [placement, matrix] of Object.entries(PLACEMENTS)) {
        const { name: title, t, doubts, refused, normal, edge, trim, snap } = await trial(name, draw, placement, matrix);
        const total = ['wrong', 'surfaceExact', 'unmarked'].map((k) => doubts.box[k] + doubts.edges[k]);
        const cells = [title, t.triangles.same, t.surfaces.same, meters(t.surfaces.apart), t.nearTriangles.same, t.nearSurfaces.same, t.nearSampled.rays ? t.nearSampled.same : 'none', total.join(', '), `${doubts.box.marked}, ${doubts.edges.marked} of ${t.nearSurfaces.rays + t.nearSampled.rays}`, refused ? `refused: ${refused}` : `${t.moved.same}, ${meters(t.moved.apart)}`, `${snap.n}, ${meters(snap.value)}`, meters(edge.line.value),
            edge.curve.n ? meters(edge.curve.value) : 'none', edge.sampled ? meters(edge.sampled) : 'none', edge.notNearest, normal.exact.n ? meters(normal.exact.value) : 'none', normal.sampled.n ? meters(normal.sampled.value) : 'none', `${normal.inward}, ${normal.kernelInward}`, `${trim.same} of ${trim.points}`];
        console.log(`| ${cells.join(' | ')} |`);
    }
