// The shapes the contract cases start from, in meters, and what they read from a model.
import { accepted, equal } from './check.mjs';

export const rect = (x0, y0, x1, y1, z = 0) => [
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
];

/** A column-major matrix that stretches along the axes, then moves. */
export const matrix = (scale = [1, 1, 1], shift = [0, 0, 0]) => ({
    elements: [scale[0], 0, 0, 0, 0, scale[1], 0, 0, 0, 0, scale[2], 0, ...shift, 1],
});
export const shift = (x, y, z) => matrix([1, 1, 1], [x, y, z]);

/** A model as the application makes one. */
export const newModel = (K) => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });

export async function box(K, x0, y0, x1, y1, z, height) {
    const model = newModel(K);
    accepted(
        await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: rect(x0, y0, x1, y1, z) }, height }),
        'a box',
    );
    return model;
}
export const box432 = (K) => box(K, 0, 0, 4, 3, 0, 2);

export async function sheet(K, x0, y0, x1, y1, z = 0) {
    const model = newModel(K);
    accepted(await K.draw.rectangle(model, { corners: rect(x0, y0, x1, y1, z) }), 'a rectangle');
    return model;
}

/** An upright cylinder of radius 1 and height 3 on the origin. */
export async function cylinder(K) {
    const model = newModel(K);
    const circle = accepted(
        await K.draw.circle(model, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }),
        'a circle',
    );
    accepted(await K.offset(model, { mode: 'push', faceIds: circle.created.faces, distance: 3 }), 'a push of a circle');
    return model;
}

/** The flat face that looks along this direction. */
export const faceToward = (q, [x, y, z]) =>
    q.faceIds().find((id) => {
        const n = q.face(id).normal;
        return n && n[0] * x + n[1] * y + n[2] * z > 0.999;
    });
export const wires = (q) => q.edgeIds().filter((id) => q.edge(id).wire);

/** What the cases compare: never ids, which differ from session to session. */
export function summary(K, model) {
    const q = K.query(model),
        { faceCount, edgeCount, vertexCount } = q.counts();
    return {
        faces: faceCount,
        edges: edgeCount,
        vertices: vertexCount,
        closed: q.bodies().map((b) => b.closed),
        problems: K.validate(model).problems.length,
    };
}
export const isBox = (K, model, what) =>
    equal(summary(K, model), { faces: 6, edges: 12, vertices: 8, closed: [true], problems: 0 }, what);
/** Null when a body is open. */
export const volume = (K, model) => K.query(model).massProperties().volume;

/** Everything a model holds, ids included: equal texts mean that nothing changed. */
export const text = (K, model) => JSON.stringify(K.saveModel(model).mesh);
/** The model read back from its saved form, with the same ids and nothing to undo. */
export const reloaded = (K, model) =>
    accepted(K.loadModel(JSON.parse(JSON.stringify(K.saveModel(model))), { tolerances: 'keep' }), 'a saved model')
        .model;

/** The smallest and largest corner of all the vertices. */
export function extent(K, model) {
    const q = K.query(model),
        at = q.vertexIds().map((id) => q.position(id));
    return [Math.min, Math.max].map((pick) => [0, 1, 2].map((i) => pick(...at.map((p) => p[i]))));
}

/** Runs work whose refusals the kernel also writes to the console, and returns how often it wrote. */
export async function quietly(work) {
    const warn = console.warn;
    let count = 0;
    console.warn = () => {
        count++;
    };
    try {
        await work();
    } finally {
        console.warn = warn;
    }
    return count;
}
