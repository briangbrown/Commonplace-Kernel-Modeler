// The models that the trials measure. Lengths are meters.
import { KMatrix4 } from '../../../../vendor.js';

const must = (r) => { if (!r?.ok) throw new Error(r?.error?.message ?? r?.message ?? 'refused'); return r; };
const level = (x0, y0, x1, y1, z = 0) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The face whose middle is nearest a point, among those that look along `toward`. */
function faceNear(K, model, at, toward) {
    const q = K.query(model), far = (f) => Math.hypot(...[0, 1, 2].map((k) => f.outline.reduce((s, v) => s + q.position(v)[k], 0) / f.outline.length - at[k]));
    return q.faceIds().map((id) => q.face(id)).filter((f) => f.flat && f.normal && Math.abs(f.normal[0] * toward[0] + f.normal[1] * toward[1] + f.normal[2] * toward[2]) > 0.99).sort((a, b) => far(a) - far(b))[0].id;
}
const push = async (K, m, face, distance) => must(await K.offset(m, { mode: 'push', faceIds: [face], distance }));
const box = async (K, m, [x0, y0, z0], [x1, y1, z1]) => must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: level(x0, y0, x1, y1, z0) }, height: z1 - z0 }));
async function cylinder(K, m, center, radius, height, normal = [0, 0, 1]) {
    const r = must(await K.draw.circle(m, { center, radius, normal }));
    await push(K, m, r.created.faces[0], height);
}
/** An outline beside the axis Z, turned about it. */
async function turned(K, m, points) {
    const r = must(await K.draw.line(m, { points, closed: true }));
    must(await K.revolve(m, { profile: { kind: 'face', faceId: r.created.faces[0] }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }));
}

export const SHAPES = {
    box: (K, m) => box(K, m, [0, 0, 0], [4, 3, 2.5]),
    cylinder: (K, m) => cylinder(K, m, [1, 2, 0], 1.3, 3),
    cone: (K, m) => turned(K, m, [[0, 0, 0], [1.5, 0, 0], [0, 0, 2]]),
    'cut cone': (K, m) => turned(K, m, [[0, 0, 0], [1.5, 0, 0], [0.6, 0, 2], [0, 0, 2]]),
    /** A slab whose outline has an arc, with an arched opening through it. */
    async arcs(K, m) {
        must(await K.draw.line(m, { points: [[0, 2, 0], [0, 0, 0], [4, 0, 0], [4, 2, 0]] }));
        must(await K.draw.arcTwoPoint(m, { start: [4, 2, 0], end: [0, 2, 0], bulge: [2, 3.1, 0] }));
        await push(K, m, K.query(m).faceIds()[0], 2);
    },
    /** A wall with a door, a window and a round hole, and a blind pocket in its top. */
    async holes(K, m) {
        await box(K, m, [0, 0, 0], [6, 0.4, 3]);
        for (const [a, b] of [[[1, 0], [2, 2.1]], [[3, 1], [4, 2]]]) {
            const r = must(await K.draw.rectangle(m, { corners: [[a[0], 0, a[1]], [b[0], 0, a[1]], [b[0], 0, b[1]], [a[0], 0, b[1]]] }));
            await push(K, m, r.created.faces[0], -0.4);
        }
        const host = faceNear(K, m, [3, 0, 1.5], [0, -1, 0]);
        const r = must(await K.draw.circle(m, { center: [5, 0, 1.5], radius: 0.35, normal: [0, -1, 0], hostFaceId: host }));
        await push(K, m, r.created.faces[0], -0.4);
        const p = must(await K.draw.rectangle(m, { corners: level(0.2, 0.1, 0.8, 0.3, 3) }));
        await push(K, m, p.created.faces[0], -0.5);
    },
    /** A cylinder through a cylinder: the edges where they meet have no closed form. */
    async crossed(K, m) {
        await cylinder(K, m, [0, 0, 0], 1, 3);
        const other = new K.Model();
        await cylinder(K, other, [0, -2, 1.5], 0.5, 4, [0, 1, 0]);
        must(await K.unite(m, { other }, { exactOnly: true }));
    },
    /** A cylinder stretched along one axis: its wall is no cylinder, and its rims are ellipses. */
    async stretched(K, m) {
        await cylinder(K, m, [0, 0, 0], 1, 2);
        must(await K.transformEntities(m, { entityIds: K.query(m).faceIds(), matrix: matrixOf([2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }, { bend: 'fold' }));
    },
};
/** A matrix of the kernel from 16 numbers by columns. */
export const matrixOf = (elements) => new KMatrix4().fromArray(elements);

const turn = (() => { // 50 degrees about a slanted axis
    const a = (50 * Math.PI) / 180, [x, y, z] = [1, 2, 3].map((v) => v / Math.sqrt(14)), [c, s] = [Math.cos(a), Math.sin(a)], k = 1 - c;
    return [c + x * x * k, x * y * k + z * s, x * z * k - y * s, 0, x * y * k - z * s, c + y * y * k, y * z * k + x * s, 0, x * z * k + y * s, y * z * k - x * s, c + z * z * k, 0, 2, -1, 0.5, 1];
})();
export const PLACEMENTS = {
    'in place': IDENTITY,
    moved: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 12.3, -4.56, 0.789, 1],
    turned: turn,
    mirrored: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3.3, 0, 0, 1],
};

/** The large models of the cost measurements: one definition each. */
const row = (n, draw) => async (K, m) => { for (let i = 0; i < n; i++) await draw(K, m, (i % 20) * 2, Math.floor(i / 20) * 2, 1 + (i % 5) / 10); };
const boxAt = (K, m, x, y, h) => box(K, m, [x, y, 0], [x + 1.2, y + 1.2, h]);
export const SIZES = {
    'flat-600': row(100, boxAt),
    'flat-2400': row(400, boxAt),
    /** 300 cylinders: 900 faces, of which 300 are curved and 600 have a round edge. */
    'curved-900': row(300, (K, m, x, y, h) => cylinder(K, m, [x, y, 0], 0.6, h)),
};
