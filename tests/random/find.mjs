// Finds what a step of a random sequence acts on: the face, edge or group nearest to a place (D005).
// Places are in meters, in the world, wherever the group stands in which a face is looked for.
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (a, d, t) => a.map((v, i) => v + d[i] * t);
const unit = (a) => a.map((v) => v / Math.hypot(...a));

/** A point through a matrix of 16 numbers by columns. */
const place = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
/** The direction at right angles to a surface, through a matrix that may stretch. */
function turnNormal(m, n) {
    const [x, y, z] = [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)];
    const across = [cross(y, z), cross(z, x), cross(x, y)];
    return unit([0, 1, 2].map((i) => across[0][i] * n[0] + across[1][i] * n[1] + across[2][i] * n[2]));
}

/** What is further away than this, in meters, is not what the step meant. */
const FAR = 1;

/** The nearest of a list, by numbers that say how far each is. Equal ones go by their shape, because ids change. */
function nearest(list, distances, limit = FAR) {
    const ranked = list
        .map((item) => {
            const { id, edges, ...shape } = item;
            return { item, far: distances(item).map((d) => Math.round(d * 1e6)), shape: JSON.stringify(shape) };
        })
        .filter(({ far }) => far[0] <= limit * 1e6);
    ranked.sort((a, b) => {
        const i = a.far.findIndex((d, k) => d !== b.far[k]);
        return i < 0 ? (a.shape < b.shape ? -1 : 1) : a.far[i] - b.far[i];
    });
    return ranked[0]?.item ?? null;
}

/** How far a point is from a straight line between two others. */
export function toSegment(p, a, b) {
    const d = sub(b, a),
        t = Math.min(1, Math.max(0, dot(sub(p, a), d) / (dot(d, d) || 1)));
    return Math.hypot(...sub(p, along(a, d, t)));
}
const sidesOf = (ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);

/** How far a point is from a face: from its plane when it is over the face, and else from its outline. */
export function toFace(p, { outline, holes, normal }) {
    const height = dot(sub(p, outline[0]), normal),
        foot = along(p, normal, -height);
    const sides = [outline, ...holes].flatMap(sidesOf);
    // over the face when a ray in its plane crosses the outline and the holes an odd number of times
    const u = unit(cross(normal, Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])),
        v = cross(normal, u);
    let over = false;
    for (const [a, b] of sides) {
        const [au, av] = [dot(sub(a, foot), u), dot(sub(a, foot), v)],
            [bu, bv] = [dot(sub(b, foot), u), dot(sub(b, foot), v)];
        if (av > 0 !== bv > 0 && au - (av * (bu - au)) / (bv - av) > 0) over = !over;
    }
    return over ? Math.abs(height) : Math.min(...sides.map(([a, b]) => toSegment(p, a, b)));
}

/** Whether two flat faces that meet lie in one plane. */
export const isInPlane = (f, g) => Math.hypot(...cross(f.normal, g.normal)) < 1e-6;

/** A point in a flat face, a millimeter beside the middle of one of its sides. Null for a curved face. */
export function insideOf(face) {
    for (const [a, b] of face.normal ? sidesOf(face.outline) : []) {
        const across = unit(cross(face.normal, sub(b, a)));
        for (const far of [0.001, -0.001]) {
            const p = along(along(a, sub(b, a), 0.5), across, far);
            if (toFace(p, face) < 1e-6) return p;
        }
    }
    return null;
}

const ROOT = { id: null, definition: 'root', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };

/** The faces of the model, or of a group that is edited, as they stand in the world. */
export function facesOf(core, group) {
    const { definition, matrix } = group ?? ROOT;
    // a curved face has no normal: no step names one
    const flat = core.faces(definition).filter((f) => f.normal);
    return flat.map((f) => ({
        ...f,
        normal: turnNormal(matrix, f.normal),
        outline: f.outline.map((p) => place(matrix, p)),
        holes: f.holes.map((ring) => ring.map((p) => place(matrix, p))),
    }));
}

/**
 * The face at a point whose sides look along a direction and against it. A flat face has no front that a user
 * can tell, so `sign` says which way its normal looks.
 */
export function faceAt(core, group, at, toward) {
    const facing = facesOf(core, group).filter((f) => Math.abs(dot(f.normal, toward)) > 0.9);
    const found = nearest(facing, (f) => [toFace(at, f)]);
    return found && { ...found, sign: Math.sign(dot(found.normal, toward)) };
}

/** The edge at a point. */
export function edgeAt(core, group, at) {
    const { definition, matrix } = group ?? ROOT;
    const edges = core
        .edges(definition)
        .map((e) => ({ id: e.id, start: place(matrix, e.start), end: place(matrix, e.end), wire: e.wire }));
    return nearest(edges, (e) => [toSegment(at, e.start, e.end)]);
}

/** The group whose box holds a point, or comes nearest to it. Of several, the one whose middle is nearest. */
export function groupAt(core, at) {
    const { definitions, instances } = core.read();
    const bounds = (i) => definitions.find((d) => d.id === i.definition).bounds; // null when everything in it was erased
    const boxes = instances.filter(bounds).map((i, order) => {
        const { min, max } = bounds(i);
        const corners = [min, max].flatMap((a) =>
            [min, max].flatMap((b) => [min, max].map((c) => place(i.matrix, [a[0], b[1], c[2]]))),
        );
        const low = [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]))),
            high = [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k])));
        return { ...i, low, high, order };
    });
    return nearest(boxes, ({ low, high, order }) => {
        const outside = at.map((v, k) => Math.max(low[k] - v, 0, v - high[k]));
        const center = low.map((v, k) => (v + high[k]) / 2);
        return [Math.hypot(...outside), Math.hypot(...sub(at, center)), order];
    });
}

/** Points on a face, each given as shares of the face's width and height. */
export function pointsOn(face, shares) {
    const [o] = face.outline;
    const u = unit(cross(Math.abs(face.normal[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], face.normal)),
        v = cross(face.normal, u);
    const range = (axis) => {
        const reach = face.outline.map((p) => dot(sub(p, o), axis));
        return [Math.min(...reach), Math.max(...reach)];
    };
    const [u0, u1] = range(u),
        [v0, v1] = range(v);
    return {
        size: Math.min(u1 - u0, v1 - v0),
        points: shares.map(([a, b]) => along(along(o, u, u0 + (u1 - u0) * a), v, v0 + (v1 - v0) * b)),
    };
}

/** The faces that hang together with one, over their edges. */
export function connected(faces, first) {
    const found = new Set([first.id]),
        edges = new Set(first.edges);
    for (let size = 0; size < found.size; ) {
        size = found.size;
        for (const f of faces)
            if (!found.has(f.id) && f.edges.some((e) => edges.has(e))) {
                found.add(f.id);
                for (const e of f.edges) edges.add(e);
            }
    }
    return [...found];
}
