// The trial read model of D003-5: plain records of one definition, the patch from one state to the next, and its use on
// the page's side. It is a trial: D003-8 writes the real one anew.
const OPTIONS = { curvature: false, faceDebug: false };
const KINDS = ['faces', 'edges', 'vertices', 'bodies'];
const NOTHING = new Float32Array(0);
const RADIANS = Math.PI / 180;
/**
 * Numbers that differ by no more are the same, in meters. The kernel can draw a full circle again, in a clone or at the same
 * place, with other last digits. At 100 m from the origin the last digit alone is worth 1.4e-14.
 */
export const LAST_DIGITS = 1e-12;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const times = (a, k) => a.map((v) => v * k);

// ── The kernel's definitions in Plumbline's shapes ──

function surfaceOf(q, id) {
    const s = q.faceSurface(id);
    if (s?.kind === 'plane') return { kind: 'plane', origin: [...s.origin], normal: [...s.normal] };
    if (s?.kind === 'cylinder') return { kind: 'cylinder', origin: [...s.origin], axis: [...s.axis], radius: s.radius };
    if (s?.kind === 'cone') return { kind: 'cone', origin: [...s.apex], axis: [...s.axis], angle: s.halfAngleDegrees * RADIANS };
    return { kind: 'sampled' };
}
/** An arc is an ellipse with two axes of one length: point(t) = center + axisU cos(start + t sweep) + axisV sin(start + t sweep). */
function curveOf(q, id) {
    const c = q.edgeCurve(id);
    if (c?.kind === 'line') return { kind: 'line' };
    const sweep = { start: c?.startDegrees * RADIANS, sweep: c?.sweepDegrees * RADIANS };
    if (c?.kind === 'arc')
        return { kind: 'arc', center: [...c.center], axisU: times(c.refAxis, c.radius), axisV: times(cross(c.normal, c.refAxis), c.radius), ...sweep };
    if (c?.kind === 'ellipse') return { kind: 'ellipse', center: [...c.center], axisU: [...c.axisU], axisV: [...c.axisV], ...sweep };
    return { kind: 'sampled', middle: [...(q.edgePointAt(id, 0.5) ?? [])] }; // no closed form to take the middle from
}

// ── The adapter's side ──

/** Whether two values hold the same data. Numbers may differ by `off`. */
export function same(a, b, off = 0) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= off;
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || a.length !== b.length) return false;
    if (ArrayBuffer.isView(a) || Array.isArray(a)) {
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !same(a[i], b[i], off)) return false;
        return true;
    }
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => same(a[k], b[k], off));
}

/** What the kernel holds now: how each record is made, and what is there. */
class Reader {
    constructor(K, model, frame) {
        this.q = K.query(model);
        this.answers = new Map();
        this.frame = frame ?? K.tessellate(model).frame(OPTIONS);
        this.triangles = new Map(this.frame.faces.map((f) => [f.face.id, f]));
        this.lines = new Map(this.frame.edges.map((e) => [e.id, e]));
        this.ids = { faces: this.q.faceIds(), edges: this.q.edgeIds(), vertices: this.q.vertexIds() };
        this.found = this.q.bodies();
        this.bodyOf = new Map(this.found.flatMap((b) => b.faceIds.map((f) => [f, b.id])));
    }
    /** The kernel's answer about a face, asked for once: it is the slowest of the reads. */
    told(id) {
        if (!this.answers.has(id)) this.answers.set(id, this.q.face(id));
        return this.answers.get(id);
    }
    sides(id) { return [...new Set(this.told(id).edgeIds.map((e) => this.q.edgeIdOf(e)))]; }
    /** `was`: the record before. Its surface stays where the triangles are the same. */
    face(id, was) {
        const f = this.told(id), drawn = this.triangles.get(id), kept = was && drawn && same(was.positions, drawn.positions);
        return {
            body: this.bodyOf.get(id), outline: [...f.outline], holes: f.holes.map((h) => [...h]),
            edges: this.sides(id),
            surface: kept ? was.surface : surfaceOf(this.q, id), positions: drawn?.positions ?? NOTHING, normals: drawn?.normals ?? NOTHING,
        };
    }
    edge(id, was) {
        const e = this.q.edge(id), points = this.lines.get(id)?.points ?? new Float64Array(0);
        return { start: e.start, end: e.end, faces: [...e.faceIds], wire: e.wire, soft: e.soft, curve: was && same(was.points, points) ? was.curve : curveOf(this.q, id), points };
    }
    /** `edges`: the edge records, from which each vertex learns its edges: the kernel's `vertex` scans the model. */
    vertex(id, around) { return { position: [...this.q.position(id)], edges: [...(around.get(id) ?? [])].sort() }; }
    bodies(faces, edges) {
        return new Map(this.found.map((b) => [b.id, { closed: b.faceIds.length > 0 && b.faceIds.every((id) => isJoined(faces.get(id), edges)), faces: [...b.faceIds] }]));
    }
}
/**
 * Whether a face has a face on the other side of each of its edges. That can be the same face, at the seam of a cylinder:
 * then the loops pass the edge twice, so they have more steps than the face has edges. A loose line does not count.
 */
function isJoined(face, edges) {
    const steps = [face.outline, ...face.holes].reduce((sum, loop) => sum + loop.length, 0);
    return face.edges.filter((id) => edges.get(id).faces.length === 1).length === steps - face.edges.length;
}

/** Every record of a model. */
export function build(K, model, frame) {
    const r = new Reader(K, model, frame), around = new Map();
    const faces = new Map(r.ids.faces.map((id) => [id, r.face(id)])), edges = new Map(r.ids.edges.map((id) => [id, r.edge(id)]));
    for (const [id, e] of edges) for (const v of [e.start, e.end]) if (v) around.set(v, (around.get(v) ?? new Set()).add(id));
    return { faces, edges, vertices: new Map(r.ids.vertices.map((id) => [id, r.vertex(id, around)])), bodies: r.bodies(faces, edges) };
}

/**
 * The records of one definition as the adapter keeps them, and the patch to its next state. `reach` says what is read again:
 * 'listed', what the frame lists; 'near', also what touches that or what went away; 'drawn', the same, but a surface or curve
 * is kept where its triangles or points are as they were (cheaper, and not equal: see the review); 'all', everything.
 */
export class Source {
    version = 0;
    constructor(K, model, { definition = 'root', reach = 'near' } = {}) {
        Object.assign(this, { K, model, definition, reach });
        this.reset();
    }
    /** Reads everything, as at the start. */
    reset() {
        this.records = build(this.K, this.model);
        this.around = new Map(); // the edges at each vertex
        for (const [id, e] of this.records.edges) this.#join(id, e, 'add');
    }
    #join(id, edge, how) {
        for (const v of [edge.start, edge.end]) {
            if (!v) continue;
            if (!this.around.has(v)) this.around.set(v, new Set());
            this.around.get(v)[how](id);
        }
    }
    /** What may have changed: the ids to read again. */
    #reached(r) {
        const { faces, edges, vertices } = this.records;
        if (this.reach === 'all') return { faces: r.ids.faces, edges: r.ids.edges, vertices: r.ids.vertices };
        const there = { faces: new Set(r.ids.faces), edges: new Set(r.ids.edges), vertices: new Set(r.ids.vertices) };
        const gone = { faces: [...faces.keys()].filter((id) => !there.faces.has(id)), edges: [...edges.keys()].filter((id) => !there.edges.has(id)) };
        const f = new Set(r.frame.reemittedFaces), e = new Set(r.frame.reemittedEdges), v = new Set();
        for (const id of r.ids.faces) if (!faces.has(id)) f.add(id);
        for (const id of r.ids.edges) if (!edges.has(id)) e.add(id);
        if (this.reach !== 'listed') {
            const sidesOf = (id) => [...(faces.get(id)?.edges ?? []), ...(there.faces.has(id) ? r.sides(id) : [])];
            for (const id of [...f, ...gone.faces]) for (const side of sidesOf(id)) e.add(side);
        }
        for (const id of [...e, ...gone.edges]) {
            const was = edges.get(id), is = there.edges.has(id) ? r.q.edge(id) : null;
            for (const end of [was?.start, was?.end, is?.start, is?.end]) if (end) v.add(end);
        }
        for (const id of r.ids.vertices) if (!vertices.has(id)) v.add(id);
        return { faces: [...f].filter((id) => there.faces.has(id)), edges: [...e].filter((id) => there.edges.has(id)), vertices: [...v].filter((id) => there.vertices.has(id)) };
    }
    /** The patch to what the model is now. `frame`: one that was just taken, because a model lists what it drew again only once. */
    step(frame, model = this.model) {
        const swapped = model !== this.model; // another model with other records stands for the definition
        this.model = model;
        const r = new Reader(this.K, model, frame), read = swapped ? r.ids : this.#reached(r), records = this.records, keep = this.reach === 'drawn' && !swapped;
        const patch = { definition: this.definition, from: String(this.version), to: String(++this.version) };
        const put = (kind, next) => {
            const set = next.filter(([id, record]) => !same(records[kind].get(id), record, LAST_DIGITS));
            const there = new Set(kind === 'bodies' ? next.map(([id]) => id) : r.ids[kind]), remove = [...records[kind].keys()].filter((id) => !there.has(id));
            patch[kind] = { set, remove };
            if (kind === 'edges') {
                for (const id of [...remove, ...set.map(([id]) => id)]) if (records.edges.has(id)) this.#join(id, records.edges.get(id), 'delete');
                for (const [id, e] of set) this.#join(id, e, 'add');
            }
            for (const id of remove) records[kind].delete(id);
            for (const [id, record] of set) records[kind].set(id, record);
        };
        put('faces', read.faces.map((id) => [id, r.face(id, keep ? records.faces.get(id) : null)]));
        if (this.reach !== 'listed') { // a face can join another body, and nothing of it is drawn again
            const moved = r.ids.faces.filter((id) => records.faces.get(id).body !== r.bodyOf.get(id));
            for (const id of moved) { const f = { ...records.faces.get(id), body: r.bodyOf.get(id) }; records.faces.set(id, f); patch.faces.set.push([id, f]); }
        }
        put('edges', read.edges.map((id) => [id, r.edge(id, keep ? records.edges.get(id) : null)]));
        put('vertices', read.vertices.map((id) => [id, r.vertex(id, this.around)]));
        put('bodies', [...r.bodies(records.faces, records.edges)]);
        this.read = Object.fromEntries(['faces', 'edges', 'vertices'].map((kind) => [kind, read[kind].length]));
        return patch;
    }
}

// ── The page's side ──

export const isEmpty = (patch) => KINDS.every((kind) => !patch[kind].set.length && !patch[kind].remove.length);
/** What the page does with a patch. */
export function apply(copy, patch) {
    if (patch.from !== copy.version) throw new Error(`The copy is at ${copy.version}, and the patch begins at ${patch.from}.`);
    for (const kind of KINDS) {
        for (const id of patch[kind].remove) copy[kind].delete(id);
        for (const [id, record] of patch[kind].set) copy[kind].set(id, record);
    }
    copy.version = patch.to;
}
/** The records that differ, each with its kind: [] when two states are the same. */
export function differences(a, b, off = 0) {
    const found = [];
    for (const kind of KINDS)
        for (const id of new Set([...a[kind].keys(), ...b[kind].keys()]))
            if (!same(a[kind].get(id), b[kind].get(id), off)) found.push({ kind, id });
    return found;
}
/** The bytes of the typed arrays in some records, and the text length of all else in them. */
export function sizeOf(records) {
    let arrays = 0;
    const rest = JSON.stringify(KINDS.map((kind) => [...records[kind]]), (_, v) => (ArrayBuffer.isView(v) ? ((arrays += v.byteLength), 0) : v)).length;
    return { arrays, rest };
}
