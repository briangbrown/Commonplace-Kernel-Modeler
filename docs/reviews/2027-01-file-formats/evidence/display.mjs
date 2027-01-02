// What the kernel draws of a definition, written on top of its records, so that a page can draw it before the kernel has loaded.
// It is derived and never the truth. Corners are places in the outline of their face, and points of common curves are only counted.
// `packDisplay` reads back what it made and compares it with the kernel's frame. FORM.md has the rules.
import { FormError } from './cbor.mjs';

export const RULE = 1; // one more whenever the rules change
export const MOST_POINTS = 1 << 20; // on the curved edges of one part: a few bytes can ask for many
const NEAR = 1e-9, NORMAL = 1e-4; // how far a computed point may be off, in meters, and a part of a normal
const FLAT = 0, ROUND = [1, 2, 3, 4]; // the ways to compute the normals of a face; see `roundNormal`
const LAGS = [1, 6]; // triangles of a flat face repeat from corner to corner, those of a strip from one pair to the next
const refuse = (why) => { throw new FormError(why); };
const differences = (list, lag = 1) => list.map((x, i) => x - (i < lag ? 0 : list[i - lag]));
const sum = (list) => list.reduce((a, b) => a + b, 0);

// ------------------------------------------------------------------------------------------------- what writer and reader share
/** The point of a curve at `t` from 0 to 1, or null for a curve whose points are stored. */
function pointOn(c, t, out) {
    if (c?.type === 'bezier-cubic') {
        const [a, b, d, e] = c.controls, s = 1 - t;
        for (let k = 0; k < 3; k++) out[k] = s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * d[k] + t * t * t * e[k];
    } else if (c?.type === 'arc' || c?.type === 'ellipse') {
        const angle = c.startAngle + c.sweepAngle * t, x = Math.cos(angle), y = Math.sin(angle);
        if (c.type === 'ellipse') { for (let k = 0; k < 3; k++) out[k] = c.center[k] + x * c.axisU[k] + y * c.axisV[k]; return out; }
        const [ux, uy, uz] = c.refAxis, [nx, ny, nz] = c.normal, r = c.radius;
        out[0] = c.center[0] + x * r * ux + y * r * (ny * uz - nz * uy);
        out[1] = c.center[1] + x * r * uy + y * r * (nz * ux - nx * uz);
        out[2] = c.center[2] + x * r * uz + y * r * (nx * uy - ny * ux);
    } else return null;
    return out;
}
/** The records of a mesh by place, the points to draw, and the walk around a face. */
class Scene {
    constructor(mesh) {
        const byId = (list) => new Map(list.map((record, i) => [record.id, i]));
        this.halfEdges = mesh.halfEdges; this.faces = mesh.faces;
        this.vertex = byId(mesh.vertices); this.halfEdge = byId(mesh.halfEdges);
        this.points = []; // x, y, z of every vertex, then of the points between the ends of curved edges, then of others
        for (const { position } of mesh.vertices) { if (!Array.isArray(position) || position.length !== 3) refuse('A vertex has no position.'); for (const x of position) this.points.push(x); }
        this.inner = new Map(); // the points between the ends of a half-edge: [place of the first, count, step]
        this.walked = new Uint8Array(mesh.halfEdges.length);
    }
    placeOf(table, id) { const i = this[table].get(id); return i === undefined ? refuse('A record names another that is not there.') : i; }
    curve(h) { const { curve, twin } = this.halfEdges[h]; return curve ?? this.halfEdges[this.halfEdge.get(twin)]?.curve; }
    /** The points between the ends of a half-edge that is drawn with `count` points, or null if its curve is none of the three. */
    between(h, count, backward) {
        const c = this.curve(h), out = new Array(3 * count - 6), p = [0, 0, 0];
        for (let i = 1, to = 0; i < count - 1; i++) { if (!pointOn(c, (backward ? count - 1 - i : i) / (count - 1), p)) return null; out[to++] = p[0]; out[to++] = p[1]; out[to++] = p[2]; }
        return out;
    }
    addInner(h, xyz) {
        const first = this.points.length / 3, count = xyz.length / 3, twin = this.halfEdge.get(this.halfEdges[h].twin);
        for (const x of xyz) this.points.push(x);
        this.inner.set(h, [first, count, 1]);
        if (twin !== undefined) this.inner.set(twin, [first + count - 1, count, -1]);
    }
    /** The points around a face, its outline and then its holes: of each half-edge those between its ends, then its end.
     *  For a point on an arc `centers` has the center, and `mates` the point beside it at the end of an arc, or else itself.
     *  An end belongs to the arc that it ends, or else to the arc that begins there. */
    outline(f) {
        const { halfEdges, inner, walked } = this, { outerLoop, innerLoops } = this.faces[f], places = [], centers = [], mates = [];
        for (const loop of [outerLoop, ...(innerLoops ?? [])]) {
            const from = this.placeOf('halfEdge', loop);
            let h = from, center = this.centerOf(h), start = this.placeOf('vertex', halfEdges[this.placeOf('halfEdge', halfEdges[h].prev)].vertex);
            do {
                if (walked[h]++) refuse('Two outlines share a half-edge.'); // so all walks together are no longer than the table
                const between = inner.get(h), next = this.placeOf('halfEdge', halfEdges[h].next), nextCenter = this.centerOf(next), end = this.placeOf('vertex', halfEdges[h].vertex);
                if (between) for (let i = 0, at = between[0]; i < between[1]; i++, at += between[2]) { places.push(at); centers.push(center); mates.push(at); }
                places.push(end);
                centers.push(center ?? nextCenter);
                mates.push(center ? (between ? between[0] + (between[1] - 1) * between[2] : start) : (inner.get(next)?.[0] ?? this.placeOf('vertex', halfEdges[next].vertex)));
                h = next; center = nextCenter; start = end;
            } while (h !== from);
        }
        return { places, centers, mates };
    }
    centerOf(h) { const c = this.curve(h); return c?.type === 'arc' ? c.center : null; }
}
/** The normal of flat triangles: the sum of what each would give, made one long. The corners `from` to `to` are places in `p`. */
function flatNormal(p, corners, from, to) {
    let x = 0, y = 0, z = 0;
    for (let i = from; i < to; i += 3) {
        const a = 3 * corners[i], b = 3 * corners[i + 1], c = 3 * corners[i + 2], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        x += uy * vz - uz * vy; y += uz * vx - ux * vz; z += ux * vy - uy * vx;
    }
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
}
/** The normal of a round face at a corner: away from the center of its arc (ways 1 and 3) or towards it (2 and 4). At the ends of
 *  an arc ways 3 and 4 take the middle between this point and the one beside it, as the kernel draws a strip that is not closed. */
function roundNormal(points, { places, centers, mates }, local, way, out) {
    const c = centers[local], a = 3 * places[local], b = 3 * (way > 2 ? mates[local] : places[local]);
    for (let k = 0; k < 3; k++) out[k] = points[a + k] + points[b + k] - 2 * c[k];
    const length = (Math.hypot(out[0], out[1], out[2]) || 1) * (way % 2 ? 1 : -1);
    for (let k = 0; k < 3; k++) out[k] /= length;
    return out;
}
/** A normal as two whole numbers of 16 bits: the octahedron around the sphere, unfolded. */
function foldNormal(x, y, z) {
    const scale = 32767 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
    let a = x * scale, b = y * scale;
    if (z < 0) [a, b] = [(32767 - Math.abs(b)) * (a < 0 ? -1 : 1), (32767 - Math.abs(a)) * (b < 0 ? -1 : 1)];
    return [Math.round(a), Math.round(b)];
}
function unfoldNormal(a, b, out) {
    let x = a / 32767, y = b / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const length = Math.hypot(x, y, z) || 1;
    out[0] = x / length; out[1] = y / length; out[2] = z / length;
    return out;
}

// ------------------------------------------------------------------------------------------------------------------------- write
/** Finds the place of a point in a list by its coordinates in 32 bits, which is how the kernel gives the corners of triangles. */
class PointIndex {
    constructor(points) { this.points = points; this.byKey = new Map(); for (let i = points.length / 3 - 1; i >= 0; i--) this.add(i); } // the first of several wins
    /** [place or -1, key under which the point would stand]. */
    find(list, at) {
        const { points, byKey } = this, x = Math.fround(list[at]), y = Math.fround(list[at + 1]), z = Math.fround(list[at + 2]);
        for (let key = x * 73856093 + y * 19349663 + z * 83492791; ; key = key * 1.5 + 1) {
            const i = byKey.get(key);
            if (!Number.isFinite(key)) refuse('A point is too far away to draw.');
            if (i === undefined) return [-1, key];
            if (Math.fround(points[3 * i]) === x && Math.fround(points[3 * i + 1]) === y && Math.fround(points[3 * i + 2]) === z) return [i, key];
        }
    }
    add(i) { this.byKey.set(this.find(this.points, 3 * i)[1], i); }
}
/** The display part of `mesh`, ready for `encode`, from a frame of the kernel; or null if it would not give back that frame. */
export function packDisplay(mesh, frame) {
    try {
        const part = partOf(mesh, frame);
        return matches(unpackDisplay(part, mesh), frame, mesh) ? part : null;
    } catch (e) { if (e instanceof FormError) return null; throw e; }
}
function partOf(mesh, frame) {
    const scene = new Scene(mesh), edges = [], soft = [], curved = [], counts = [], ways = [], stored = [];
    frame.edges.forEach(({ id, points, soft: isSoft }, i) => {
        const h = scene.halfEdge.get(id), count = points.length / 3;
        edges.push(h);
        if (isSoft) soft.push(i);
        if (count === 2) return;
        const wanted = points.subarray(3, points.length - 3), near = (xyz) => (xyz?.every((x, k) => Math.abs(x - wanted[k]) <= NEAR) ? xyz : null);
        const ahead = near(scene.between(h, count, false)), xyz = ahead ?? near(scene.between(h, count, true));
        curved.push(i); counts.push(count); ways.push(ahead ? 1 : xyz ? 2 : 0);
        if (!xyz) for (const x of wanted) stored.push(x);
        scene.addInner(h, xyz ?? wanted);
    });
    const { points } = scene, known = new PointIndex(points), faceAt = new Map(mesh.faces.map((f, i) => [f.id, i]));
    const patterns = new Map(), sizes = [], lags = [], corners = [], plain = [[], [], []], free = [[], [], [], [], [], []];
    for (const { face, positions, normals } of frame.faces) {
        const f = faceAt.get(face.id), outline = scene.outline(f), length = outline.places.length, ring = new Map(), local = [];
        for (let i = length - 1; i >= 0; i--) ring.set(known.find(points, 3 * outline.places[i])[0], i);
        for (let i = 0; i < positions.length; i += 3) {
            let [at] = known.find(positions, i);
            if (at < 0) { at = points.length / 3; for (let k = i; k < i + 3; k++) { points.push(positions[k]); stored.push(positions[k]); } known.add(at); } // a point on no edge
            local.push(ring.get(at) ?? length + at);
        }
        const way = wayOf(scene, outline, local, positions, normals);
        if (way === null) { addFree(free, f, local, normals); continue; }
        const key = local.join();
        let pattern = patterns.get(key);
        if (pattern === undefined) { patterns.set(key, pattern = patterns.size); sizes.push(local.length / 3); lags.push(way ? 1 : 0); for (const x of differences(local, LAGS[way ? 1 : 0])) corners.push(x); }
        plain[0].push(f); plain[1].push(pattern); plain[2].push(way);
    }
    return [differences(edges), differences(soft), differences(curved), counts, ways, stored, sizes, lags, corners, differences(plain[0]), plain[1], plain[2], differences(free[0]), ...free.slice(1)];
}
/** The way to compute all normals of a face, or null if they must be stored. */
function wayOf(scene, outline, local, positions, normals) {
    if (local.length > 6 * outline.places.length) return null;
    const near = (n, i) => Math.abs(normals[i] - n[0]) <= NORMAL && Math.abs(normals[i + 1] - n[1]) <= NORMAL && Math.abs(normals[i + 2] - n[2]) <= NORMAL, flat = flatNormal(positions, Uint32Array.from(local, (_, i) => i), 0, local.length), n = [0, 0, 0];
    if (local.every((_, c) => near(flat, 3 * c))) return FLAT;
    if (!local.every((at) => outline.centers[at])) return null;
    return ROUND.find((way) => local.every((at, c) => near(roundNormal(scene.points, outline, at, way, n), 3 * c))) ?? null;
}
/** A face whose normals are stored: each different corner once, and the triangles between them. */
function addFree([faces, vertices, triangles, places, folded, corners], f, local, normals) {
    const seen = new Map(), list = [];
    let last = 0, lastCorner = 0;
    local.forEach((at, c) => {
        const [a, b] = foldNormal(normals[3 * c], normals[3 * c + 1], normals[3 * c + 2]), key = `${at},${a},${b}`;
        let v = seen.get(key);
        if (v === undefined) { seen.set(key, v = list.length); list.push([a, b]); places.push(at - last); last = at; const before = list[v - 1] ?? [0, 0]; folded.push(a - before[0], b - before[1]); }
        corners.push(v - lastCorner); lastCorner = v;
    });
    faces.push(f); vertices.push(list.length); triangles.push(local.length / 3);
}
/** Whether a display says what a frame says: the same triangles to the last bit, and normals and edges that are near enough. */
export function matches(display, frame, mesh) {
    const faces = new Map(display.faces.map((f, i) => [mesh.faces[f].id, i])), edges = new Map(display.edges.map((h, i) => [mesh.halfEdges[h].id, i]));
    if (faces.size !== frame.faces.length || edges.size !== frame.edges.length) return false;
    for (const x of frame.faces) {
        const i = faces.get(x.face.id);
        if (i === undefined || display.starts[i + 1] - display.starts[i] !== x.triangleVertexCount) return false;
        for (let c = 0; c < x.triangleVertexCount; c++) {
            const v = display.corners[display.starts[i] + c];
            for (let k = 0; k < 3; k++) if (!Object.is(display.positions[3 * v + k] + 0, x.positions[3 * c + k] + 0) || !(Math.abs(display.normals[3 * v + k] - x.normals[3 * c + k]) <= 2 * NORMAL)) return false;
        }
    }
    for (const e of frame.edges) {
        const i = edges.get(e.id), from = 3 * display.pointStarts[i];
        if (i === undefined || 3 * display.pointStarts[i + 1] - from !== e.points.length || !!display.soft[i] !== e.soft) return false;
        for (let k = 0; k < e.points.length; k++) if (!(Math.abs(display.points[from + k] - e.points[k]) <= NEAR)) return false;
    }
    return true;
}

// -------------------------------------------------------------------------------------------------------------------------- read
const listOf = (list) => (Array.isArray(list) ? list : refuse('A list of the display part is missing.'));
function wholes(list, least, limit = Number.MAX_SAFE_INTEGER) { for (const x of listOf(list)) if (!Number.isSafeInteger(x) || x < least || x >= limit) refuse('A number of the display part is out of range.'); return list; }
/** Different places below `limit`, from their differences. */
function places(steps, limit) {
    const seen = new Uint8Array(limit);
    let at = 0;
    return listOf(steps).map((step) => { at += step; if (!Number.isSafeInteger(at) || at < 0 || at >= limit || seen[at]++) refuse('A place of the display part is out of range, or stands twice.'); return at; });
}
/** What to draw, as buffers: { faces, starts, corners, positions, normals, edges, soft, pointStarts, points }. `faces` and `edges`
 *  are places in the tables of `mesh`. Refuses, with a FormError, a part that does not fit the records: then it is dropped. The
 *  points of curves are taken from `left`, which all parts of a file can share. */
export function unpackDisplay(part, mesh, left = { points: MOST_POINTS }) {
    if (!Array.isArray(part) || part.length !== 18) refuse('The display part is not in its form.');
    const scene = new Scene(mesh), edges = places(part[0], mesh.halfEdges.length), soft = new Uint8Array(edges.length), sizes = new Uint32Array(edges.length).fill(2);
    for (const i of places(part[1], edges.length)) soft[i] = 1;
    readCurves(scene, edges, sizes, places(part[2], edges.length), wholes(part[3], 3), wholes(part[4], 0, 3), listOf(part[5]), left);
    return { ...readFaces(scene, part), ...readEdges(scene, edges, sizes), soft };
}
/** Puts all points in their order: of the vertices, between the ends of curved edges, and the stored ones that are left. */
function readCurves(scene, edges, sizes, curved, counts, ways, stored, left) {
    if (counts.length !== curved.length || ways.length !== curved.length) refuse('The lists of curved edges differ in length.');
    if (sum(counts) > MOST_POINTS || (left.points -= sum(counts)) < 0) refuse('The display part has too many points.');
    if (stored.length % 3 || !stored.every((x) => typeof x === 'number')) refuse('The stored points are broken.');
    let used = 0;
    curved.forEach((edge, i) => {
        const count = counts[i], h = edges[edge], size = 3 * (count - 2);
        if (scene.inner.has(h)) refuse('An edge stands twice.');
        if (!ways[i] && used + size > stored.length) refuse('A stored point is missing.');
        const xyz = ways[i] ? scene.between(h, count, ways[i] === 2) : stored.slice(used, used += size);
        if (!xyz) refuse('The points of a curve of another kind are not stored.');
        sizes[edge] = count; scene.addInner(h, xyz);
    });
    while (used < stored.length) scene.points.push(stored[used++]);
}
/** The triangles that many faces share: for each pattern its different places, and its corners as places among those. */
function readPatterns(sizes, lags, steps) {
    if (3 * sum(wholes(sizes, 1)) !== listOf(steps).length || wholes(lags, 0, LAGS.length).length !== sizes.length) refuse('The patterns differ in length.');
    let from = 0;
    return sizes.map((size, n) => {
        const seen = new Map(), lag = LAGS[lags[n]], local = steps.slice(from, from += 3 * size), corners = new Uint32Array(3 * size);
        for (let i = 0; i < local.length; i++) {
            const at = local[i] += i < lag ? 0 : local[i - lag];
            if (!Number.isSafeInteger(at) || at < 0) refuse('A pattern is out of range.');
            let v = seen.get(at);
            if (v === undefined) seen.set(at, v = seen.size);
            corners[i] = v;
        }
        return { places: [...seen.keys()], corners };
    });
}
function readFaces(scene, [, , , , , , patternSizes, patternLags, patternSteps, plainSteps, plainPatterns, ways, freeSteps, freeVertices, freeTriangles, freePlaces, freeNormals, freeCorners]) {
    const { points } = scene, patterns = readPatterns(patternSizes, patternLags, patternSteps), plain = places(plainSteps, scene.faces.length), free = places(freeSteps, scene.faces.length);
    wholes(plainPatterns, 0, patterns.length); wholes(ways, 0, ROUND.length + 1); wholes(freeVertices, 1); wholes(freeTriangles, 1);
    if (plain.length !== plainPatterns.length || plain.length !== ways.length || free.length !== freeVertices.length || free.length !== freeTriangles.length || listOf(freePlaces).length !== sum(freeVertices) || listOf(freeNormals).length !== 2 * freePlaces.length || listOf(freeCorners).length !== 3 * sum(freeTriangles)) refuse('The lists of faces differ in length.');
    const outlines = plain.map((f, i) => { const outline = scene.outline(f); if (patterns[plainPatterns[i]].corners.length > 6 * outline.places.length) refuse('A pattern is too long for its face.'); return outline; }); // so few bytes cannot ask for many corners
    const vertices = plainPatterns.reduce((n, p) => n + patterns[p].places.length, freePlaces.length), cornerCount = plainPatterns.reduce((n, p) => n + patterns[p].corners.length, freeCorners.length);
    const positions = new Float32Array(3 * vertices), normals = new Float32Array(3 * vertices), corners = new Uint32Array(cornerCount), faces = [...plain, ...free], starts = new Uint32Array(faces.length + 1), n = [0, 0, 0];
    let v = 0, c = 0;
    const put = (outline, local) => { const length = outline.places.length, place = 3 * (local < length ? outline.places[local] : local - length); if (!(place < points.length)) refuse('A corner is out of range.'); for (let k = 0; k < 3; k++) positions[3 * v + k] = points[place + k]; };
    plain.forEach((_, i) => {
        const outline = outlines[i], pattern = patterns[plainPatterns[i]], first = v;
        for (const local of pattern.places) {
            put(outline, local);
            if (ways[i] !== FLAT) { if (!outline.centers[local]) refuse('A round face has a corner on no arc.'); normals.set(roundNormal(points, outline, local, ways[i], n), 3 * v); }
            v++;
        }
        for (const at of pattern.corners) corners[c++] = first + at;
        starts[i + 1] = c;
        if (ways[i] === FLAT) { const normal = flatNormal(positions, corners, starts[i], c); for (let k = first; k < v; k++) normals.set(normal, 3 * k); }
    });
    let p = 0, q = 0;
    free.forEach((f, i) => {
        const outline = scene.outline(f), first = v;
        let at = 0, a = 0, b = 0;
        for (const end = v + freeVertices[i]; v < end; v++, p++) {
            at += freePlaces[p]; a += freeNormals[2 * p]; b += freeNormals[2 * p + 1];
            if (!Number.isSafeInteger(at) || at < 0 || !Number.isInteger(a) || !Number.isInteger(b) || Math.abs(a) > 32767 || Math.abs(b) > 32767) refuse('A corner with its own normal is out of range.');
            put(outline, at); normals.set(unfoldNormal(a, b, n), 3 * v);
        }
        at = 0;
        for (const end = c + 3 * freeTriangles[i]; c < end; c++) { at += freeCorners[q++]; if (!Number.isInteger(at) || at < 0 || at >= freeVertices[i]) refuse('A corner is out of range.'); corners[c] = first + at; }
        starts[plain.length + i + 1] = c;
    });
    if (new Set(faces).size !== faces.length) refuse('A face stands twice.');
    return { faces, starts, corners, positions, normals };
}
function readEdges(scene, edges, sizes) {
    const pointStarts = new Uint32Array(edges.length + 1);
    sizes.forEach((size, i) => { pointStarts[i + 1] = pointStarts[i] + size; });
    const points = new Float64Array(3 * pointStarts[edges.length]), from = scene.points;
    edges.forEach((h, i) => {
        const { vertex, twin } = scene.halfEdges[h], between = scene.inner.get(h);
        let to = 3 * pointStarts[i];
        const put = (place) => { points[to++] = from[3 * place]; points[to++] = from[3 * place + 1]; points[to++] = from[3 * place + 2]; };
        put(scene.placeOf('vertex', scene.halfEdges[scene.placeOf('halfEdge', twin)].vertex));
        if (between) for (let k = 0, at = between[0]; k < between[1]; k++, at += between[2]) put(at);
        put(scene.placeOf('vertex', vertex));
    });
    return { edges, pointStarts, points };
}
