// What the core tests share. Everything here goes through the members of the core and holds no state.
export const FT = 0.3048,
    IN = 0.0254;
export const UP = [0, 0, 1];

/** A point, or any list of lengths, given in feet. */
export const ft = (...lengths) => lengths.map((v) => v * FT);
export const ft3 = (volume) => volume / FT ** 3;
/** The corners of a level rectangle, in feet. */
export const level = (x0, y0, x1, y1, z = 0) => [ft(x0, y0, z), ft(x1, y0, z), ft(x1, y1, z), ft(x0, y1, z)];
/** A matrix that moves by feet. */
export const moveBy = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...ft(x, y, z), 1];

/** A small seeded generator (mulberry32), so that a failure repeats. */
export function generator(seed) {
    const next = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    const whole = (from, to) => from + Math.floor(next() * (to - from + 1));
    return { next, whole, pick: (list) => list[whole(0, list.length - 1)] };
}

/** The value of an edit that must succeed. */
export async function ok(result) {
    const r = await result;
    if (!r.ok) throw new Error(`Refused: ${r.message}`);
    return r.value;
}

/** The face that looks along a direction and lies furthest that way. */
export function faceToward(core, direction, definition) {
    const along = (p) => p[0] * direction[0] + p[1] * direction[1] + p[2] * direction[2];
    const facing = core.faces(definition).filter((f) => along(f.normal) > 0.99);
    return facing.sort((a, b) => along(b.outline[0]) - along(a.outline[0]))[0];
}

/** The volume of the definition that an instance places, in its own size, or without one that of the model itself. */
export function volumeOf(core, instance) {
    const { definitions, instances } = core.read(),
        definition = instance ? instances.find((i) => i.id === instance).definition : 'root';
    return definitions.find((d) => d.id === definition).volume;
}

/** Draw a level rectangle and push it up. The numbers are feet. */
export async function box(core, x0, y0, x1, y1, height, inside) {
    const definition = inside ? core.read().instances.find((i) => i.id === inside).definition : 'root';
    const [face] = (await ok(core.run('rectangle', { corners: level(x0, y0, x1, y1), inside }))).faces;
    const up = core.faces(definition).find((f) => f.id === face).normal[2] > 0 ? 1 : -1;
    await ok(core.run('push', { face, distance: up * height * FT, inside }));
}

/** The same, made into a group. Everything loose in the root goes with it. Returns the instance. */
export async function boxGroup(core, ...feet) {
    await box(core, ...feet);
    return (await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }))).instance;
}

const byId = (a, b) => (a.id < b.id ? -1 : 1);

/** The whole document, ids included, to compare a state of one core with a later state of the same core. */
export const everything = (core) => {
    const { definitions, instances } = core.read();
    return {
        definitions: definitions
            .sort(byId)
            .map((d) => ({ ...d, faces: core.faces(d.id).sort(byId), edges: core.edges(d.id).sort(byId) })),
        instances,
        saved: JSON.parse(core.save()),
    };
};

/** What two documents must share to be the same model: shape, paint, names and places, but no ids (KC-14). */
export const model = (core) => {
    const { definitions, instances } = core.read();
    const sorted = (list) => list.map((x) => JSON.stringify(x)).sort();
    const shape = new Map(
        definitions.map(({ id, ...facts }) => [
            id,
            {
                ...facts,
                faces: sorted(
                    core.faces(id).map(({ normal, outline, holes, color }) => ({ normal, outline, holes, color })),
                ),
                edges: sorted(core.edges(id).map(({ start, end, curve, wire }) => ({ start, end, curve, wire }))),
            },
        ]),
    );
    return {
        root: shape.get('root'),
        placed: instances.map((i) => ({ matrix: i.matrix, ...shape.get(i.definition) })),
    };
};
