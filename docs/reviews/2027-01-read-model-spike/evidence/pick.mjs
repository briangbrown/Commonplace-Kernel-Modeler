// Picking and snapping from the read model alone, as the page would do it: no kernel here. Everything is in the
// definition's own coordinates.
const TURN = 2 * Math.PI, NEAR = 1e-9;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

// ── Edges ──

/** The point at a share of an edge's length, 0 to 1, or null when only its display points are known. */
export function pointOn(model, edge, t) {
    const { curve, points } = edge;
    if (curve.kind === 'line') return along(model.vertices.get(edge.start).position, sub(model.vertices.get(edge.end).position, model.vertices.get(edge.start).position), t);
    if (curve.kind === 'sampled') return t === 0.5 ? curve.middle : t === 0 ? [...points.slice(0, 3)] : t === 1 ? [...points.slice(-3)] : null;
    const angle = curve.start + t * curve.sweep;
    return along(along(curve.center, curve.axisU, Math.cos(angle)), curve.axisV, Math.sin(angle));
}
/** The points that snapping offers, as infer() in app.js does: corners, middles and centers. */
export function snaps(model) {
    const found = [...model.vertices].map(([id, v]) => ({ kind: 'endpoint', id, point: v.position }));
    for (const [id, e] of model.edges) {
        if (e.soft) continue;
        if (e.start !== e.end) found.push({ kind: 'midpoint', id, point: pointOn(model, e, 0.5) });
        if (e.curve.center) found.push({ kind: 'center', id, point: e.curve.center });
    }
    return found;
}
/** The square of the distance from a point to a ray, and how far along the ray that is. */
function toRay(p, o, d) {
    const w = sub(p, o), far = Math.max(0, dot(w, d)), off = sub(w, d.map((v) => v * far));
    return { square: dot(off, off), far };
}
/** The point of an edge that is nearest a ray, as { t, point, gap }. Its display points find it, and its curve makes it exact. */
export function nearestOn(model, edge, o, d) {
    const p = edge.points, n = p.length / 3, at = (t) => { const point = pointOn(model, edge, t); return { t, point, square: toRay(point, o, d).square }; };
    if (edge.curve.kind === 'line') {
        const a = pointOn(model, edge, 0), v = sub(pointOn(model, edge, 1), a), w = sub(a, o), vv = dot(v, v), vd = dot(v, d), down = vv - vd * vd;
        const t = down < 1e-18 * vv ? 0 : Math.min(1, Math.max(0, (vd * dot(w, d) - dot(w, v)) / down)), best = at(t);
        return { t, point: best.point, gap: Math.sqrt(best.square) };
    }
    if (edge.curve.kind === 'sampled') return null;
    let best = at(0);
    for (let i = 1; i < n; i++) { const next = at(i / (n - 1)); if (next.square < best.square) best = next; }
    // Newton on the slope of the square of the distance
    const { axisU, axisV, center, start, sweep } = edge.curve;
    let t = best.t;
    for (let i = 0; i < 12; i++) {
        const angle = start + t * sweep, [c, s] = [Math.cos(angle), Math.sin(angle)], flat = (v) => sub(v, d.map((x) => x * dot(v, d)));
        const r = flat(sub(along(along(center, axisU, c), axisV, s), o)), one = flat(along(axisU.map((v) => -v * s), axisV, c)), two = flat(along(axisU.map((v) => -v * c), axisV, -s));
        const bend = dot(one, one) + dot(r, two), move = dot(r, one) / sweep / (bend > 0 ? bend : dot(one, one));
        t = Math.min(1, Math.max(0, t - move));
        if (Math.abs(move) < 1e-15) break;
    }
    const exact = at(t);
    if (exact.square < best.square) best = exact;
    return { t: best.t, point: best.point, gap: Math.sqrt(best.square) };
}

// ── Faces ──

/** The distance along the ray to the nearest display triangle of a face, or null. */
function triangleHit(f, o, d) {
    const p = f.positions;
    let best = null;
    for (let i = 0; i < p.length; i += 9) {
        const a = [p[i], p[i + 1], p[i + 2]], u = [p[i + 3] - a[0], p[i + 4] - a[1], p[i + 5] - a[2]], v = [p[i + 6] - a[0], p[i + 7] - a[1], p[i + 8] - a[2]];
        const h = cross(d, v), det = dot(u, h);
        if (Math.abs(det) < 1e-14) continue;
        const w = sub(o, a), x = dot(w, h) / det;
        if (x < 0 || x > 1) continue;
        const k = cross(w, u), y = dot(d, k) / det;
        if (y < 0 || x + y > 1) continue;
        const far = dot(v, k) / det;
        if (far > NEAR && (best === null || far < best.far)) best = { far, i };
    }
    return best;
}
/** How often an edge crosses the half plane that begins at `p`, runs along `up`, and is square to `side`. */
function crossings(model, edge, p, side, up, ahead) {
    const counts = (q) => dot(sub(q, p), up) > 0 && ahead(q);
    if (edge.curve.center) {
        const { center, axisU, axisV, start, sweep } = edge.curve, [a, b, c] = [dot(axisU, side), dot(axisV, side), dot(sub(p, center), side)], size = Math.hypot(a, b);
        if (size <= Math.abs(c)) return 0;
        const mid = Math.atan2(b, a), wide = Math.acos(c / size);
        return [mid - wide, mid + wide].filter((angle) => {
            const from = sweep > 0 ? start : start + sweep, turn = (((angle - from) % TURN) + TURN) % TURN;
            return turn < Math.abs(sweep) && counts(along(along(center, axisU, Math.cos(angle)), axisV, Math.sin(angle)));
        }).length;
    }
    const pts = edge.curve.kind === 'line' ? [model.vertices.get(edge.start).position, model.vertices.get(edge.end).position] : Array.from({ length: edge.points.length / 3 }, (_, i) => [...edge.points.subarray(3 * i, 3 * i + 3)]);
    let n = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
        const [s, e] = [dot(sub(pts[i], p), side), dot(sub(pts[i + 1], p), side)];
        if (s >= 0 !== e >= 0 && counts(along(pts[i], sub(pts[i + 1], pts[i]), s / (s - e)))) n++;
    }
    return n;
}
/** Whether a point of a face's surface is on the face: its edges are crossed an odd number of times on the way out. */
export function onFace(model, f, p) {
    const s = f.surface;
    let side, up, ahead = () => true;
    if (s.kind === 'plane') { // any way out in the plane. This one is parallel to nothing that is drawn
        const u = unit(cross(s.normal, Math.abs(s.normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), v = cross(s.normal, u);
        up = along(u.map((x) => x * Math.cos(0.7321)), v, Math.sin(0.7321)); side = cross(s.normal, up);
    } else { // along the axis, on this side of it
        const out = sub(sub(p, s.origin), s.axis.map((x) => x * dot(sub(p, s.origin), s.axis)));
        up = s.axis; side = unit(cross(s.axis, out)); ahead = (q) => dot(sub(q, s.origin), out) > 0;
    }
    let n = 0;
    for (const id of f.edges) n += crossings(model, model.edges.get(id), p, side, up, ahead);
    return n % 2 === 1;
}
/** Where a ray meets a surface, nearest first. */
function surfaceHits(s, o, d) {
    if (s.kind === 'plane') { const turn = dot(d, s.normal); return Math.abs(turn) < 1e-12 ? [] : [dot(sub(s.origin, o), s.normal) / turn]; }
    const w = sub(o, s.origin), [da, wa] = [dot(d, s.axis), dot(w, s.axis)], k = s.kind === 'cone' ? 1 + Math.tan(s.angle) ** 2 : 1;
    const a = dot(d, d) - k * da * da, b = dot(d, w) - k * da * wa, c = dot(w, w) - k * wa * wa - (s.kind === 'cylinder' ? s.radius ** 2 : 0), root = b * b - a * c;
    if (root < 0 || Math.abs(a) < 1e-15) return [];
    const r = Math.sqrt(root);
    return [(-b - r) / a, (-b + r) / a].sort((x, y) => x - y).filter((t) => s.kind === 'cylinder' || wa + t * da > 0);
}
/** The box around a face's triangles, which its surface leaves by less than `slack`. */
function missesBox(f, o, d) {
    f.box ??= boxOf(f.positions);
    let [from, to] = [0, Infinity];
    for (let k = 0; k < 3; k++) {
        const [a, b] = [(f.box.low[k] - o[k]) / d[k], (f.box.high[k] - o[k]) / d[k]];
        if (Number.isNaN(a) || Number.isNaN(b)) continue;
        from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b));
    }
    return from > to;
}
function boxOf(p) {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3], p[i]); high[i % 3] = Math.max(high[i % 3], p[i]); }
    const slack = 0.01 + 0.05 * Math.max(...high.map((v, k) => v - low[k]));
    return { low: low.map((v) => v - slack), high: high.map((v) => v + slack) };
}
/**
 * The first face that a ray meets: { face, point, distance, exact }. `by` is 'triangles' for the nearest display triangle with
 * the point moved onto the surface, or 'surfaces', which looks at the exact surface inside the exact edges.
 */
export function pick(model, o, d, by = 'surfaces') {
    let best = null;
    for (const [id, f] of model.faces) {
        if (missesBox(f, o, d)) continue;
        const exact = f.surface.kind !== 'sampled';
        let far = null;
        if (by === 'triangles' || !exact) {
            far = triangleHit(f, o, d)?.far ?? null;
            if (far !== null && exact) { const near = surfaceHits(f.surface, o, d).sort((a, b) => Math.abs(a - far) - Math.abs(b - far))[0]; if (near !== undefined) far = near; }
        } else far = surfaceHits(f.surface, o, d).find((t) => t > NEAR && onFace(model, f, along(o, d, t))) ?? null;
        if (far !== null && (!best || far < best.distance)) best = { face: id, distance: far, exact };
    }
    return best && { ...best, point: along(o, d, best.distance) };
}
/** How close a ray passes a line between two points, looking no farther along the ray than `limit`. */
function gapOf(a, b, o, d, limit) {
    const v = sub(b, a), w = sub(o, a), vv = dot(v, v), vd = dot(v, d), down = vv - vd * vd, held = (t) => Math.min(1, Math.max(0, t));
    let t = down > 1e-18 * vv ? held((dot(w, v) - vd * dot(w, d)) / down) : 0;
    const far = Math.min(limit, Math.max(0, t * vd - dot(w, d)));
    t = vv > 0 ? held((dot(w, v) + far * vd) / vv) : 0;
    return Math.hypot(...sub(along(a, v, t), along(o, d, far)));
}
/**
 * Whether a pick is only approximate: the ray, up to what it hits, comes as close to the display line of a sampled edge, or to
 * the triangles of a sampled surface, as that display can be wrong. The kernel draws chords that leave a curve by about a
 * thousandth of its size, for which the diagonal of the box around it stands here.
 */
export function isApproximate(model, o, d, hit) {
    if (hit && !hit.exact) return true;
    const limit = hit?.distance ?? Infinity;
    const passes = (shape, p, lines) => {
        shape.error ??= 1e-3 * diagonalOf(p);
        const point = (i) => [p[i], p[i + 1], p[i + 2]];
        for (const [i, j] of lines()) if (gapOf(point(i), point(j), o, d, limit) < shape.error) return true;
        return false;
    };
    for (const e of model.edges.values())
        if (e.curve.kind === 'sampled' && passes(e, e.points, function* () { for (let i = 0; i + 5 < e.points.length; i += 3) yield [i, i + 3]; })) return true;
    for (const f of model.faces.values())
        if (f.surface.kind === 'sampled' && passes(f, f.positions, function* () { for (let i = 0; i < f.positions.length; i += 9) yield* [[i, i + 3], [i + 3, i + 6], [i + 6, i]]; })) return true;
    return false;
}
function diagonalOf(p) {
    const of = (k) => p.filter((_, i) => i % 3 === k);
    return Math.hypot(...[0, 1, 2].map((k) => Math.max(...of(k)) - Math.min(...of(k))));
}
/** The direction a face looks at a point of it: exact, or for a sampled surface that of the nearest triangle. */
export function normalAt(f, p) {
    const s = f.surface, flat = [...f.normals.subarray(0, 3)];
    if (s.kind === 'plane') return s.normal;
    const nearest = () => {
        let best = 0, least = Infinity;
        for (let i = 0; i < f.positions.length; i += 3) { const far = Math.hypot(...sub(p, [...f.positions.subarray(i, i + 3)])); if (far < least) { least = far; best = i; } }
        return [...f.normals.subarray(best, best + 3)];
    };
    if (s.kind === 'sampled') return f.normals.length ? nearest() : flat;
    const w = sub(p, s.origin), out = unit(along(w, s.axis, -dot(w, s.axis)));
    const n = s.kind === 'cylinder' ? out : unit(along(out.map((x) => x * Math.cos(s.angle)), s.axis, -Math.sin(s.angle)));
    return dot(n, nearest()) < 0 ? n.map((x) => -x) : n; // the wall of a hole looks at its axis
}
