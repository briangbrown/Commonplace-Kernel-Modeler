// Makes one step of a random sequence with the operations of the application (D005). generate.mjs says how a step
// names what it acts on, and find.mjs finds it. Lengths in a step are in feet.
import { FT } from '../core/helpers.mjs';
import { connected, edgeAt, faceAt, facesOf, groupAt, pointsOn } from './find.mjs';

const meters = (p) => p.map((v) => v * FT);
const GONE = { ok: false, message: 'There is nothing at that place any more.', gone: true };

const MOVE = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const SCALE = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
function turn([x, y, z], degrees) {
    const a = (degrees * Math.PI) / 180,
        [c, s] = [Math.cos(a), Math.sin(a)],
        k = 1 - c;
    return [
        ...[c + x * x * k, x * y * k + z * s, x * z * k - y * s, 0],
        ...[x * y * k - z * s, c + y * y * k, y * z * k + x * s, 0],
        ...[x * z * k + y * s, y * z * k - x * s, c + z * z * k, 0],
        ...[0, 0, 0, 1],
    ];
}
const times = (a, b) =>
    Array.from({ length: 16 }, (_, i) =>
        [0, 1, 2, 3].reduce((sum, k) => sum + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0),
    );
/** A matrix that acts about a point instead of the origin. */
const about = (p, m) => times(MOVE(...p), times(m, MOVE(...p.map((v) => -v))));

/** The document while a sequence is played, and what the next step may refer to. */
export class Table {
    constructor(core) {
        this.core = core;
        this.drawn = null; // the newest face, for the face 'last'
        this.pushed = null; // the newest edit when that was a push, for `correct`
        this.copied = null; // the newest edit when that was a copy, or a count after one, for `count`
        this.opening = []; // the faces that the newest push made, for a step with `opening`
        this.group = null; // the group in which the step edits
        this.copies = 0; // for the names of the copies
        this.erases = []; // what the step takes from a part: its definition, what it had, and the ids that are to go
    }
    /** The faces and lines of a definition. */
    part(definition) {
        return { faces: this.core.faces(definition), edges: this.core.edges(definition) };
    }
    face(target) {
        if (target !== 'last') return faceAt(this.core, this.group, meters(target.at), target.toward);
        const face = facesOf(this.core, this.group).find((f) => f.id === this.drawn);
        return face && { ...face, sign: 1 };
    }
    /** The ids of all things named, or null when one of them is gone. */
    ids(list = [], find) {
        const found = list.map(find);
        return found.every(Boolean) ? found.map((x) => x.id) : null;
    }
    faces(list) {
        return this.ids(list, (t) => this.face(t));
    }
    edges(list) {
        return this.ids(list, (p) => edgeAt(this.core, this.group, meters(p)));
    }
    groups(list) {
        return this.ids(list, (p) => groupAt(this.core, meters(p)));
    }
    /** The faces that the newest push made, each with its lines: what a box around them selects. */
    openingIds() {
        const faces = this.part(this.group?.definition).faces.filter((f) => this.opening.includes(f.id));
        return [...new Set(faces.flatMap((f) => [f.id, ...f.edges]))];
    }
    run(name, args) {
        return this.core.run(name, { ...args, inside: this.group?.id });
    }
    erase(entities, isOpening = false) {
        const definition = this.group?.definition ?? 'root';
        this.erases = [{ definition, was: this.part(definition), gone: new Set(entities), isOpening }];
        return this.run('erase', { entities });
    }
    /** Makes a group of faces and lines. It keeps them and nothing else, and the model keeps nothing that only they had. */
    async makeGroup(faces, edges) {
        const was = this.part('root'),
            taken = new Set([
                ...faces,
                ...edges,
                ...was.faces.filter((f) => faces.includes(f.id)).flatMap((f) => f.edges),
            ]),
            stays = new Set(was.faces.filter((f) => !taken.has(f.id)).flatMap((f) => f.edges)),
            r = await this.run('makeGroup', { faces, edges });
        if (!r.ok) return r;
        const { definition } = this.core.read().instances.find((i) => i.id === r.value.instance),
            others = [...was.faces, ...was.edges].map((x) => x.id).filter((id) => !taken.has(id));
        this.erases = [
            { definition: 'root', was, gone: new Set([...taken].filter((id) => !stays.has(id))) },
            { definition, was, gone: new Set(others) },
        ];
        return r;
    }
    /** Edits what the step names, unless one of these things is gone. */
    edit(name, step, args) {
        const [faces, edges, groups] = [this.faces(step.faces), this.edges(step.edges), this.groups(step.groups)];
        if (!faces || !edges || !groups) return GONE;
        return this.run(name, { ...args, faces, edges, entities: [...faces, ...edges], instances: groups });
    }
    /** Every solid and sheet that hangs together with a face can be named by that face. */
    async transform(step, matrix) {
        const face = step.connectedTo && this.face(step.connectedTo);
        if ((step.connectedTo && !face) || (step.opening && !this.openingIds().length)) return GONE;
        const all = step.opening ? this.openingIds() : face && connected(facesOf(this.core, this.group), face),
            args = { matrix, copy: !!step.copy, id: `copy ${++this.copies}` },
            r = all
                ? await this.run('transform', { ...args, entities: all, instances: [] })
                : await this.edit('transform', step, args);
        if (r.ok && step.copy)
            this.copied = { ids: [args.id], by: step.by, loose: !step.groups, group: this.group, counted: false };
        return r;
    }
}

// How each kind of step is made. A step is refused when it answers `ok: false`.
/** @type {Record<string, (t: Table, step: any) => any>} */
const MAKE = {
    rectangle(t, { corners, on, from, to }) {
        if (corners) return t.run('rectangle', { corners: corners.map(meters) });
        const face = t.face(on);
        if (!face) return GONE;
        const across = [from, [to[0], from[1]], to, [from[0], to[1]]];
        return t.run('rectangle', { corners: pointsOn(face, across).points });
    },
    circle(t, { center, radius, normal, on }) {
        if (!on) return t.run('circle', { center: meters(center), radius: radius * FT, normal });
        const face = t.face(on);
        if (!face) return GONE;
        const { points, size } = pointsOn(face, [center]);
        return t.run('circle', { center: points[0], radius: radius * size, normal: face.normal, face: face.id });
    },
    arc: (t, { start, end, bulge }) => t.run('arc', { start: meters(start), end: meters(end), bulge: meters(bulge) }),
    line(t, { points, closed, on, from, to }) {
        if (points) return t.run('line', { points: points.map(meters), closed: !!closed });
        const face = t.face(on);
        return face ? t.run('line', { points: pointsOn(face, [from, to]).points }) : GONE;
    },
    // an outline drawn before, edge by edge
    closeChain(t, { points }) {
        const edges = t.edges(points.map((p, i) => p.map((v, k) => (v + points[(i + 1) % points.length][k]) / 2)));
        return t.run('closeChain', { points: points.map(meters), edges: edges ?? [] });
    },
    async push(t, step) {
        const face = t.face(step.face);
        if (!face) return GONE;
        const faces = () => t.part(t.group?.definition).faces.map((f) => f.id),
            before = faces(),
            r = await t.run('push', { face: face.id, distance: face.sign * step.distance * FT });
        if (r.ok) t.opening = faces().filter((id) => !before.includes(id));
        if (r.ok) t.pushed = { face: face.id, sign: face.sign, group: t.group };
        return r;
    },
    // the same push by another distance, in place of the one before
    async correct(t, { distance }) {
        const { pushed } = t;
        if (!pushed) return GONE;
        const args = {
            face: pushed.face,
            distance: pushed.sign * distance * FT,
            correct: true,
            inside: pushed.group?.id,
        };
        return t.core.run('push', args);
    },
    // `3x` or `/3` after a copy by Move. A count after a count takes its place, when loose shapes were copied
    async count(t, { times: n, divide }) {
        const { copied } = t;
        if (!copied?.by) return GONE;
        const matrices = Array.from({ length: n }, (_, i) => {
            const share = divide ? (i + 1) / n : i + 1;
            return MOVE(...meters(copied.by.map((v) => v * share)));
        });
        const id = `copy ${++t.copies}`,
            r = await t.core.run('arrayCopies', { matrices, id, follows: copied.ids, inside: copied.group?.id });
        if (!r.ok) return r;
        t.copied = { ...copied, ids: [...copied.ids, id], counted: true };
        return { ...r, replaced: copied.loose && copied.counted };
    },
    inset(t, step) {
        const face = t.face(step.face);
        return face ? t.run('inset', { face: face.id, distance: step.distance * FT }) : GONE;
    },
    move: (t, step) => t.transform(step, MOVE(...meters(step.by))),
    turn: (t, step) => t.transform(step, about(meters(step.about), turn(step.axis, step.degrees))),
    scale: (t, step) => t.transform(step, about(meters(step.about), SCALE(...step.by))),
    // with `outline`, as a double click selects a face
    erase(t, step) {
        if (step.groups) return t.edit('erase', step);
        if (step.opening) return t.openingIds().length ? t.erase(t.openingIds(), true) : GONE;
        const [faces, edges] = [t.faces(step.faces), t.edges(step.edges)];
        if (!faces || !edges) return GONE;
        const around = step.outline ? t.part(t.group?.definition).faces.filter((f) => faces.includes(f.id)) : [];
        return t.erase([...new Set([...faces, ...edges, ...around.flatMap((f) => f.edges)])]);
    },
    paint: (t, step) => t.edit('paint', step, { color: step.color }),
    makeGroup(t, { connectedTo, edges = [] }) {
        const [face, lines] = [connectedTo && t.face(connectedTo), t.edges(edges)];
        if (!lines || (connectedTo && !face)) return GONE;
        return t.makeGroup(face ? connected(facesOf(t.core, null), face) : [], lines);
    },
    makeUnique: (t, step) => onGroup(t, step, (instance) => t.run('makeUnique', { instance })),
    rename: (t, step) => onGroup(t, step, (instance) => t.run('rename', { instance, name: step.name })),
    explode: (t, step) => onGroup(t, step, (instance) => t.run('explode', { instance })),
    boolean: (t, step) =>
        onGroup(t, step, (instance) => {
            const [other] = t.groups([step.with]) ?? [];
            if (!other || other === instance) return GONE;
            return t.run('boolean', { kind: step.kind, instance, other });
        }),
    followMe(t, { path, profile }) {
        const face = t.face(profile),
            around = path.around && t.face(path.around),
            edges = path.around ? around?.edges : t.edges(path.along);
        return face && edges ? t.run('followMe', { path: edges, profile: face.id }) : GONE;
    },
    reopen: (t) => t.core.open(t.core.save()),
};
function onGroup(t, { group }, run) {
    const [id] = t.groups([group]) ?? [];
    return id ? run(id) : GONE;
}

/** Makes a step. Answers what the operation answered, or that the thing is gone. */
export async function make(t, step) {
    t.group = step.inside ? groupAt(t.core, meters(step.inside)) : null;
    t.erases = [];
    if (step.inside && !t.group) return GONE;
    const before = { pushed: t.pushed, copied: t.copied };
    if (step.do !== 'correct') t.pushed = null;
    if (step.do !== 'count') t.copied = null;
    const r = await MAKE[step.do](t, step);
    // a refused edit leaves the push or the copy before it the newest
    if (!r.ok) Object.assign(t, before);
    else if (r.value?.faces?.length) t.drawn = r.value.faces.at(-1);
    return r;
}
