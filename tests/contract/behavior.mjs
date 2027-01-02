// What the application takes for granted when a kernel call succeeds: what each verb makes, which fields it
// returns, what undo restores and what the queries answer. D003's table calls this part "Behavior".
import { accepted, equal, near, ok, refused } from './check.mjs';
import {
    box,
    box432,
    cylinder,
    extent,
    faceToward,
    isBox,
    matrix,
    newModel,
    quietly,
    rect,
    reloaded,
    sheet,
    shift,
    summary,
    text,
    volume,
    wires,
} from './shapes.mjs';

/** @type {[number, number, number]} */
const UP = [0, 0, 1];
const top = (K, model) => faceToward(K.query(model), UP);
/** A 1 by 2 profile across the start of a 10 m path. Returns the operands of `sweep`. */
async function profileAndPath(K, model) {
    const profile = accepted(
        await K.draw.rectangle(model, {
            corners: [
                [0, 0, 0],
                [1, 0, 0],
                [1, 0, 2],
                [0, 0, 2],
            ],
        }),
        'the profile',
    );
    const path = accepted(
        await K.draw.line(model, {
            points: [
                [0, 0, 0],
                [0, 10, 0],
            ],
        }),
        'the path',
    );
    return { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds };
}

/** The corners of an upright rectangle, a meter high, between two points on the ground. */
const standing = ([x0, y0], [x1, y1]) => [
    [x0, y0, 0],
    [x1, y1, 0],
    [x1, y1, 1],
    [x0, y0, 1],
];

/* The verbs the application commits with: how each is called, and a call it must refuse. */
const VERBS = {
    'draw.line': {
        run: (K, m, _, options) =>
            K.draw.line(
                m,
                {
                    points: [
                        [2, 0, 2],
                        [2, 3, 2],
                    ],
                },
                options,
            ),
        refuse: (K, m) => K.draw.line(m, { points: [[0, 0, 2]] }),
        code: 'invalid-operands',
    },
    'draw.rectangle': {
        run: (K, m, _, options) => K.draw.rectangle(m, { corners: rect(1, 1, 2, 2, 2) }, options),
        refuse: (K, m) => K.draw.rectangle(m, { corners: rect(1, 1, 1, 1, 2) }),
        code: 'degenerate-rectangle',
    },
    'draw.circle': {
        run: (K, m, _, options) =>
            K.draw.circle(m, { center: [2, 1.5, 2], radius: 1, normal: UP, hostFaceId: top(K, m) }, options),
        refuse: (K, m) => K.draw.circle(m, { center: [2, 1.5, 2], radius: 0, normal: UP }),
        code: 'radius-too-small',
    },
    'draw.arcTwoPoint': {
        run: (K, m, _, options) =>
            K.draw.arcTwoPoint(m, { start: [1, 1, 2], end: [3, 1, 2], bulge: [2, 2, 2] }, options),
        refuse: (K, m) => K.draw.arcTwoPoint(m, { start: [1, 1, 2], end: [3, 1, 2], bulge: [2, 1, 2] }),
        code: 'collinear-points',
    },
    'draw.cuboid': {
        run: (K, m, _, options) =>
            K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(6, 0, 7, 1) }, height: 1 }, options),
        refuse: (K, m) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(6, 0, 7, 1) }, height: 0 }),
        code: 'degenerate-height',
    },
    offset: {
        run: (K, m, _, options) => K.offset(m, { mode: 'push', faceIds: [top(K, m)], distance: 1 }, options),
        refuse: (K, m) => K.offset(m, { mode: 'push', faceIds: [top(K, m)], distance: -5 }),
        code: 'too-far',
    },
    erase: {
        run: (K, m, _, options) => K.erase(m, { entityIds: [top(K, m)] }, options),
        refuse: (K, m) => K.erase(m, { entityIds: ['nothing-has-this-id'] }),
        code: 'unknown-entity',
    },
    move: {
        run: (K, m, _, options) => K.move(m, { matrix: shift(1, 2, 3) }, options),
        refuse: (K, m) => K.move(m, { matrix: matrix([2, 2, 2]) }),
        code: 'not-rigid',
    },
    transformEntities: {
        run: (K, m, _, options) =>
            K.transformEntities(m, { entityIds: [top(K, m)], matrix: shift(0, 0, 1) }, { bend: 'fold', ...options }),
        refuse: (K, m) =>
            K.transformEntities(m, { entityIds: [top(K, m)], matrix: matrix([-1, 1, 1]) }, { bend: 'fold' }),
        code: 'reflects',
    },
    unite: {
        prepare: (K) => box(K, 1, 1, 5, 4, 1, 2),
        run: (K, m, other, options) => K.unite(m, { other }, options),
        refuse: (K, m) => K.unite(m, { other: newModel(K) }),
        code: 'unsupported-input',
    },
    subtract: {
        prepare: (K) => box(K, 1, 1, 5, 4, 1, 2),
        run: (K, m, other, options) => K.subtract(m, { other }, options),
        refuse: (K, m) => K.subtract(m, { other: newModel(K) }),
        code: 'unsupported-input',
    },
    intersect: {
        prepare: (K) => box(K, 1, 1, 5, 4, 1, 2),
        run: (K, m, other, options) => K.intersect(m, { other }, options),
        refuse: (K, m) => K.intersect(m, { other: newModel(K) }),
        code: 'unsupported-input',
    },
    sweep: {
        start: (K) => newModel(K),
        prepare: (K, m) => profileAndPath(K, m),
        run: (K, m, operands, options) => K.sweep(m, operands, options),
        refuse: (K, m, operands) => K.sweep(m, { ...operands, profileFaceId: 'nothing-has-this-id' }),
        code: 'unknown-face',
    },
    insert: {
        prepare: (K) => box(K, 10, 0, 11, 1, 0, 1),
        run: (K, m, other, options) => K.insert(m, { other }, options),
        refuse: (K, m) => K.insert(m, { other: m }),
        code: 'same-operand',
    },
};

/** How many entities a result names: what the verb made, took away and changed. None: it did nothing. */
const named = ({ created, removed, became }) =>
    [created, removed, became].flatMap((lists) => Object.values(lists)).reduce((n, ids) => n + ids.length, 0);

const steps = Object.entries(VERBS).map(([verb, { start = box432, prepare = () => null, run, refuse, code }]) => ({
    name: `${verb}: one history step; a dry run or a refusal changes nothing`,
    async run({ K }) {
        const source = await start(K),
            operands = await prepare(K, source);
        // a loaded model has nothing to undo, so every step found below is the verb's
        const model = reloaded(K, source),
            before = text(K, model);
        const dry = accepted(await run(K, model, operands, { dryRun: true }), `a dry run of ${verb}`);
        ok(dry.value?.frame?.edges.length, 'a dry run returns a frame to draw');
        await quietly(async () => refused(await refuse(K, model, operands), code, verb));
        equal(text(K, model), before, 'the model after a dry run and a refusal');
        equal(K.undo(model), false, 'undo after a dry run and a refusal');

        const result = accepted(await run(K, model, operands), verb);
        const after = text(K, model);
        ok(after !== before, `${verb} changed nothing`);
        ok(named(result) > 0, 'the result names what the verb changed');
        equal(K.undo(model), true, 'undo of the verb');
        equal(text(K, model), before, 'the model after one undo');
        equal(K.undo(model), false, 'a second undo');
        equal(K.redo(model), true, 'redo of the verb');
        equal(text(K, model), after, 'the model after redo');
    },
}));

export const verbs = Object.keys(VERBS);

export const behavior = [
    {
        name: 'a new model is empty, and has nothing to undo or redo',
        async run({ K }) {
            const model = newModel(K);
            equal(summary(K, model), { faces: 0, edges: 0, vertices: 0, closed: [], problems: 0 }, 'a new model');
            equal([K.undo(model), K.redo(model)], [false, false], 'undo and redo');
        },
    },
    ...steps,

    {
        name: 'a verb that changes nothing is accepted, names nothing, and is a history step that undo takes back exactly',
        async run({ K }) {
            const apart = await box432(K),
                points = [
                    [0, 0, 0],
                    [4, 0, 0],
                ],
                arc = { start: [0, 9, 0], end: [2, 9, 0], bulge: [1, 9.5, 0] };
            accepted(await K.move(apart, { matrix: matrix([1, 1, 1], [20, 0, 0]) }), 'a shift');
            for (const [what, run] of Object.entries({
                'a line over an edge': (m) => K.draw.line(m, { points }),
                'a rectangle over a face': (m) => K.draw.rectangle(m, { corners: rect(0, 0, 4, 3) }),
                'an arc over an arc': (m) => K.draw.arcTwoPoint(m, arc),
                'a subtraction of a solid that is apart': (m) => K.subtract(m, { other: apart }),
                'a union with the same solid': async (m) => K.unite(m, { other: await box432(K) }),
                'an intersection with the same solid': async (m) => K.intersect(m, { other: await box432(K) }),
            })) {
                const source = await box432(K);
                if (what.startsWith('an arc')) accepted(await K.draw.arcTwoPoint(source, arc), 'the first arc');
                const model = reloaded(K, source),
                    before = text(K, model);
                equal(named(accepted(await run(model), what)), 0, `what the result of ${what} names`);
                equal([K.undo(model), text(K, model) === before], [true, true], `undo of ${what}`);
                equal(K.undo(model), false, `a second undo of ${what}`);
            }
        },
    },

    {
        name: 'offset: a push that only moves the corners of an open shape names nothing, though it changes the model',
        async run({ K }) {
            const model = newModel(K);
            accepted(await K.draw.rectangle(model, { corners: rect(0, 0, 4, 3) }), 'a rectangle');
            accepted(
                await K.draw.line(model, {
                    points: [
                        [2, 0, 0],
                        [2, 3, 0],
                    ],
                }),
                'a line across it',
            );
            const push = { mode: 'push', faceIds: [K.query(model).faceIds()[0]], distance: 1 };
            ok(named(accepted(await K.offset(model, push), 'the first push')) > 0, 'the first push raises walls');
            const before = text(K, model);
            equal(named(accepted(await K.offset(model, push), 'the second push')), 0, 'what the second push names');
            ok(text(K, model) !== before, 'the second push changed nothing');
        },
    },

    /* ── What the drawing verbs make ── */
    {
        name: 'draw.line: an open run leaves loose edges, a closed one makes a face',
        async run({ K }) {
            const model = newModel(K),
                q = K.query(model);
            const open = accepted(
                await K.draw.line(model, {
                    points: [
                        [0, 0, 0],
                        [4, 0, 0],
                        [4, 3, 0],
                    ],
                }),
                'an open run',
            );
            equal(
                [open.created.faces.length, open.created.halfEdges.length, wires(q).length],
                [0, 4, 2],
                'faces, half-edges and loose edges of an open run',
            );
            equal(
                open.value.halfEdgeIds.map((id) => q.edgeIdOf(id)).sort(),
                wires(q).sort(),
                'the edges the result names',
            );
            const closed = accepted(
                await K.draw.line(model, {
                    points: [
                        [10, 0, 0],
                        [14, 0, 0],
                        [14, 3, 0],
                    ],
                    closed: true,
                }),
                'a closed run',
            );
            equal(
                [closed.created.faces.length, closed.value.halfEdgeIds.length],
                [1, 3],
                'faces and edges of a closed run',
            );
        },
    },
    {
        name: 'draw.circle: one face, and one closed edge with its center and radius',
        async run({ K }) {
            const model = newModel(K),
                q = K.query(model);
            const r = accepted(await K.draw.circle(model, { center: [1, 2, 3], radius: 0.5, normal: UP }), 'a circle');
            equal([r.created.faces.length, q.edgeIds().length], [1, 1], 'faces and edges');
            const edge = q.edge(q.edgeIds()[0]),
                curve = q.edgeCurve(edge.id);
            equal([edge.curve, curve.kind, edge.start === edge.end], ['arc', 'arc', true], 'the edge');
            const line = q.edgePolyline(edge.id);
            equal([line.length > 8, line[0]], [true, line.at(-1)], 'the closed line that stands for it');
            near(
                line.map((p) => Math.hypot(p[0] - 1, p[1] - 2)),
                line.map(() => 0.5),
                'how far its points are from the middle',
            );
            near(
                [curve.center, [curve.radius, curve.sweepDegrees]].flat(),
                [1, 2, 3, 0.5, 360],
                'center, radius and sweep in degrees',
            );
            near(q.edgeLength(edge.id), Math.PI, 'its length');
        },
    },
    {
        name: 'draw.circle over itself: makes no face, and names all edges around the one that is there',
        async run({ K }) {
            const model = newModel(K),
                circle = { center: [1, 2, 3], radius: 0.5, normal: UP };
            const { created } = accepted(await K.draw.circle(model, circle), 'a circle');
            const again = accepted(await K.draw.circle(model, circle), 'the same circle'),
                q = K.query(model),
                edges = (ids) => [...new Set(ids.map((id) => q.edgeIdOf(id)))].sort();
            equal([again.created.faces, q.faceIds()], [[], created.faces], 'faces');
            equal(edges(again.value.edgeIds), edges(q.face(created.faces[0]).edgeIds), 'the edges around the face');
        },
    },
    {
        name: 'draw.circle: a host face puts the circle on a curved wall, where it cuts the wall',
        async run({ K }) {
            const model = await cylinder(K),
                q = K.query(model),
                hostFaceId = q.faceIds().find((id) => !q.face(id).flat);
            accepted(
                await K.draw.circle(model, { center: [1, 0, 1.5], radius: 0.3, normal: [1, 0, 0], hostFaceId }),
                'a circle on the wall',
            );
            equal([summary(K, model).faces, summary(K, model).closed], [4, [true]], 'faces and bodies');
        },
    },
    {
        name: 'draw.arcTwoPoint: an arc through its bulge, open until a line closes it',
        async run({ K }) {
            const model = newModel(K),
                q = K.query(model);
            accepted(await K.draw.arcTwoPoint(model, { start: [0, 0, 0], end: [2, 0, 0], bulge: [1, 1, 0] }), 'an arc');
            const [id] = q.edgeIds(),
                curve = q.edgeCurve(id);
            near(
                [...curve.center, curve.radius, Math.abs(curve.sweepDegrees)],
                [1, 0, 0, 1, 180],
                'center, radius and sweep',
            );
            near(q.edgePointAt(id, 0.5), [1, 1, 0], 'the point half-way along');
            const chord = accepted(
                await K.draw.line(model, {
                    points: [
                        [2, 0, 0],
                        [0, 0, 0],
                    ],
                }),
                'the chord',
            );
            equal(chord.created.faces.length, 1, 'faces the chord made');
        },
    },

    /* ── What the editing verbs make ── */
    {
        name: "offset: a push of a lone face, and of a solid's face, gives a closed solid and keeps the face",
        async run({ K }) {
            const model = await sheet(K, 0, 0, 4, 3),
                [face] = K.query(model).faceIds();
            const r = accepted(await K.offset(model, { mode: 'push', faceIds: [face], distance: 2 }), 'a push');
            isBox(K, model, 'a pushed rectangle');
            near([volume(K, model), extent(K, model)].flat(2), [24, 0, 0, 0, 4, 3, 2], 'its volume and extent');
            equal(r.value.ids, [face], 'the face the result names');
            accepted(await K.offset(model, { mode: 'push', faceIds: [face], distance: -0.5 }), 'a push back');
            near(volume(K, model), 18, 'the volume after a push back');
        },
    },
    {
        name: "offset: the mode 'wall' closes a solid beside a flat face, whose line it keeps, and gives the top a new id",
        run: async ({ K }) => {
            const model = await sheet(K, 0, 0, 4, 3),
                q = K.query(model);
            const points = [
                [1, 0, 0],
                [1, 3, 0],
            ];
            accepted(await K.draw.line(model, { points }), 'the dividing line');
            const { faceId: face } = q.pickFace(
                    [0.5, 1, 9],
                    UP.map((v) => -v),
                ),
                { faceId: other } = q.pickFace(
                    [2, 1, 9],
                    UP.map((v) => -v),
                ),
                distance = 2 * q.face(face).normal[2];
            const { became } = accepted(await K.offset(model, { mode: 'wall', faceIds: [face], distance }), 'the wall'),
                { faceId: above } = q.pickFace(
                    [0.5, 1, 9],
                    UP.map((v) => -v),
                );
            equal([q.counts().faceCount, q.kindOf(face), q.kindOf(other)], [7, 'face', 'face'], 'the faces');
            near(extent(K, model)[1][2], 2, 'the height');
            equal(became.faces.find((b) => b.face === above)?.from, [face], 'what the top came from');
            near(volume(K, model), 6, 'the volume');
        },
    },
    {
        name: 'extract: a face alone keeps its id and its front, out of a solid and out of a flat shape',
        run: async ({ K }) => {
            const flat = await sheet(K, 0, 0, 4, 3);
            const points = [
                [1, 0, 0],
                [1, 3, 0],
            ];
            accepted(await K.draw.line(flat, { points }), 'the dividing line');
            for (const model of [await box432(K), flat]) {
                const q = K.query(model);
                for (const id of q.faceIds()) {
                    const alone = K.query(accepted(K.extract(model, { entityIds: [id] }), 'extract').model);
                    equal(alone.faceIds(), [id], 'the faces');
                    near(alone.face(id).normal, q.face(id).normal, 'the way it looks');
                }
            }
        },
    },
    {
        name: 'unite, subtract, intersect: a flat face on a solid hinders none of them, and stays where its solid is kept',
        run: async ({ K }) => {
            /** A box of 4 by 3 by 2 with a flat face beside its bottom. */
            const withFlat = async () => {
                const model = await box432(K);
                const points = [
                    [4, 0, 0],
                    [7, 0, 0],
                    [7, 3, 0],
                    [4, 3, 0],
                ];
                accepted(await K.draw.line(model, { points, closed: true }), 'the flat face');
                equal(summary(K, model).closed, [false], 'whether the kernel calls the whole closed');
                near(volume(K, model), 24, 'the volume of the closed part');
                return model;
            };
            // the volume and the number of faces, with that shape as the model and as the other one
            for (const [verb, asModel, asOther] of /** @type {const} */ ([
                ['unite', [27, 12], [27, 12]],
                ['subtract', [23, 12], [3, 6]],
                ['intersect', [1, 6], [1, 6]],
            ])) {
                const cutter = () => box(K, 1, 1, 2, 2, 1, 4),
                    [shape, other] = [await withFlat(), await cutter()],
                    before = text(K, shape);
                accepted(await K[verb](other, { other: shape }), `${verb}, as the other model`);
                equal(text(K, shape), before, 'the other model');
                accepted(await K[verb](shape, { other: await cutter() }), `${verb}, as the model`);
                const found = [shape, other].map((m) => [volume(K, m), K.query(m).counts().faceCount]);
                near(found.flat(), [asModel, asOther].flat(), `${verb}: volumes and faces`);
            }
        },
    },
    {
        name: 'offset: a face drawn on a solid cuts a pocket, or an opening through a wall',
        async run({ K }) {
            const wall = await box(K, 0, 0, 6, 0.5, 0, 3);
            for (const [depth, left, faces] of [
                [-0.2, 8.6, 11],
                [-0.5, 8, 10],
            ]) {
                const model = wall.clone();
                const outline = accepted(
                    await K.draw.rectangle(model, {
                        corners: [
                            [2, 0, 1],
                            [4, 0, 1],
                            [4, 0, 2],
                            [2, 0, 2],
                        ],
                    }),
                    'a window outline',
                );
                accepted(
                    await K.offset(model, { mode: 'push', faceIds: [outline.created.faces[0]], distance: depth }),
                    'the cut',
                );
                const { faces: count, closed } = summary(K, model);
                equal([count, closed], [faces, [true]], `faces and bodies after a cut of ${depth}`);
                near(volume(K, model), left, `volume after a cut of ${depth}`);
            }
        },
    },
    {
        name: 'erase: a face leaves its edges, and an edge between two flat faces joins them',
        async run({ K }) {
            const model = await sheet(K, 0, 0, 4, 3),
                q = K.query(model);
            const line = accepted(
                await K.draw.line(model, {
                    points: [
                        [2, 0, 0],
                        [2, 3, 0],
                    ],
                }),
                'a dividing line',
            );
            equal(q.counts().faceCount, 2, 'faces of a divided rectangle');
            accepted(await K.erase(model, { entityIds: [q.edgeIdOf(line.value.halfEdgeIds[0])] }), 'erasing the line');
            equal(
                summary(K, model),
                { faces: 1, edges: 4, vertices: 4, closed: [false], problems: 0 },
                'the joined rectangle',
            );
            accepted(await K.erase(model, { entityIds: q.faceIds() }), 'erasing the face');
            equal([q.counts().faceCount, wires(q).length], [0, 4], 'faces and loose edges left');

            // the paint of a face goes when the lineage says that the face went
            const solid = await box432(K),
                face = top(K, solid);
            const erased = accepted(await K.erase(solid, { entityIds: [face] }), 'erasing the top of a box');
            equal(
                erased.became.faces.map((b) => [b.kind, b.face]),
                [['removed', face]],
                'the lineage of the erased face',
            );
            equal(
                K.query(solid)
                    .bodies()
                    .map((b) => b.closed),
                [false],
                'whether the box is still closed',
            );
        },
    },
    {
        name: 'erase: faces and the line between them go in one call, and that line alone fills the hole again as it goes',
        async run({ K }) {
            /** A 10 by 10 face around a hole of 4 by 4 that two faces fill, and what makes up these two. */
            const filledHole = async () => {
                const model = await sheet(K, 0, 0, 10, 10),
                    q = K.query(model);
                accepted(await K.draw.rectangle(model, { corners: rect(3, 3, 7, 7) }), 'an inner rectangle');
                const points = [
                    [5, 3, 0],
                    [5, 7, 0],
                ];
                const { halfEdgeIds } = accepted(await K.draw.line(model, { points }), 'a dividing line').value;
                const halves = q.faceIds().filter((id) => !q.face(id).holes.length);
                equal([q.counts().faceCount, halves.length], [3, 2], 'the faces, and those in the hole');
                return { model, q, halves, line: q.edgeIdOf(halfEdgeIds[0]) };
            };
            const together = await filledHole();
            accepted(await K.erase(together.model, { entityIds: [...together.halves, together.line] }), 'one call');
            equal([together.q.counts().faceCount, wires(together.q).length], [1, 0], 'faces and loose edges left');

            const apart = await filledHole();
            accepted(await K.erase(apart.model, { entityIds: apart.halves }), 'erasing the faces');
            equal(apart.q.counts().faceCount, 1, 'faces left without the two');
            const filled = accepted(await K.erase(apart.model, { entityIds: [apart.line] }), 'erasing the line');
            equal([filled.created.faces.length, apart.q.counts().faceCount], [1, 2], 'faces made, and faces then');
        },
    },
    {
        name: "move: a rigid map of the whole model, also from the math entry's Matrix4",
        async run({ K, KMatrix4 }) {
            const model = await box432(K);
            accepted(
                await K.move(model, { matrix: { elements: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1] } }),
                'a quarter turn',
            );
            near(
                extent(K, model),
                [
                    [7, 0, 0],
                    [10, 4, 2],
                ],
                'the extent after a quarter turn and a shift',
            );
            accepted(await K.move(model, { matrix: new KMatrix4().makeTranslation(-7, 0, 0) }), 'a shift');
            near(
                [extent(K, model), volume(K, model)].flat(2),
                [0, 0, 0, 3, 4, 2, 24],
                'the extent and volume after a shift',
            );
        },
    },
    {
        name: 'transformEntities: moves part of a model, folding what it is joined to',
        async run({ K }) {
            // the sample's roof: a slab whose ridge line is lifted
            const model = await box432(K),
                q = K.query(model);
            const ridge = accepted(
                await K.draw.line(model, {
                    points: [
                        [0, 1.5, 2],
                        [4, 1.5, 2],
                    ],
                }),
                'the ridge',
            );
            accepted(
                await K.transformEntities(
                    model,
                    { entityIds: ridge.value.halfEdgeIds, matrix: shift(0, 0, 1) },
                    { bend: 'fold' },
                ),
                'lifting the ridge',
            );
            near(volume(K, model), 30, 'the volume of the gable');
            equal(
                [summary(K, model).closed, q.faceIds().filter((id) => !q.face(id).flat).length],
                [[true], 0],
                'bodies, and faces that are not flat',
            );
        },
    },
    {
        name: 'transformEntities: stretches a whole model, loose edges too, and keeps every id',
        async run({ K }) {
            const model = await box432(K),
                q = K.query(model);
            accepted(
                await K.draw.line(model, {
                    points: [
                        [10, 0, 0],
                        [11, 0, 0],
                    ],
                }),
                'a loose edge',
            );
            const ids = () => [q.faceIds(), q.edgeIds(), q.vertexIds()],
                before = ids();
            accepted(
                await K.transformEntities(
                    model,
                    { entityIds: [...q.faceIds(), ...wires(q)], matrix: matrix([2, 1, 1]) },
                    { bend: 'fold', imprint: false },
                ),
                'a stretch',
            );
            near([extent(K, model), volume(K, model)].flat(2), [0, 0, 0, 22, 3, 2, 48], 'the extent and volume');
            equal(ids(), before, 'the ids');
        },
    },
    {
        name: 'transformEntities: without imprint, what is moved leaves no edges in what it comes to touch',
        async run({ K }) {
            for (const [options, faces] of /** @type {[object, number][]} */ ([
                [{ imprint: false }, 7],
                [{}, 8],
            ])) {
                const model = await box432(K);
                const square = accepted(
                    await K.draw.rectangle(model, { corners: rect(1, 1, 2, 2, 5) }),
                    'a square above the box',
                );
                accepted(
                    await K.transformEntities(
                        model,
                        { entityIds: square.created.faces, matrix: shift(0, 0, -3) },
                        { bend: 'fold', ...options },
                    ),
                    'lowering it onto the box',
                );
                equal(summary(K, model).faces, faces, `faces with the options ${JSON.stringify(options)}`);
            }
        },
    },
    {
        name: 'planTransform: previews a transform or says why not, and leaves the model alone',
        async run({ K }) {
            const model = await box432(K),
                before = text(K, model),
                entityIds = [top(K, model)];
            const plan = K.planTransform(model, { entityIds, matrix: shift(0, 0, 1) }, { bend: 'fold' });
            equal(plan.ok, true, 'the plan of a lift');
            near(volume(K, plan.preview), 36, 'the volume of the preview');
            equal(
                K.tessellate(plan.preview).frame({ curvature: false, faceDebug: false }).faces.length,
                6,
                'faces drawn from the preview',
            );
            const mirrored = K.planTransform(model, { entityIds, matrix: matrix([-1, 1, 1]) }, { bend: 'fold' });
            // unlike a verb's refusal, a plan's has its code and sentence at the top level
            equal(
                [mirrored.ok, mirrored.code, typeof mirrored.message],
                [false, 'reflects', 'string'],
                'the plan of a mirror',
            );
            equal(
                [text(K, model) === before, K.undo(model), summary(K, model).faces],
                [true, true, 0],
                'the model afterwards, with only the box to undo',
            );
        },
    },
    {
        name: 'unite, subtract, intersect: exact, closed, and the other model is only read',
        async run({ K }) {
            for (const [verb, faces, left] of [
                ['unite', 12, 15],
                ['subtract', 9, 7],
                ['intersect', 6, 1],
            ]) {
                const model = await box(K, 0, 0, 2, 2, 0, 2),
                    other = await box(K, 1, 1, 3, 3, 1, 2),
                    before = text(K, other);
                const r = accepted(await K[verb](model, { other }), verb);
                equal(
                    [r.value.engine, r.value.faceted, r.notices.length],
                    ['exact', 0, 0],
                    `the engine, facets and notices of ${verb}`,
                );
                equal(
                    [summary(K, model).faces, summary(K, model).closed],
                    [faces, [true]],
                    `faces and bodies after ${verb}`,
                );
                near(volume(K, model), left, `the volume after ${verb}`);
                equal(text(K, other), before, 'the other model');
            }
        },
    },
    {
        name: 'unite: solids that do not touch stay two bodies in one model',
        async run({ K }) {
            const model = await box432(K);
            accepted(await K.unite(model, { other: await box(K, 10, 0, 11, 1, 0, 1) }), 'unite');
            equal([summary(K, model).faces, summary(K, model).closed], [12, [true, true]], 'faces and bodies');
            near(volume(K, model), 25, 'the volume');
        },
    },
    {
        name: 'insert: fills an empty model, and names the faces that get a new id because the model has used the old one',
        async run({ K }) {
            const other = await box432(K),
                faces = K.query(other).faceIds(),
                before = text(K, other);
            const fresh = newModel(K);
            accepted(await K.insert(fresh, { other }), 'insert into a new model');
            equal(K.query(fresh).faceIds(), faces, 'the ids in a new model');

            // a clone keeps its ids, and so do the planes that an emptied model remembers
            const used = other.clone(),
                q = K.query(used);
            accepted(await K.erase(used, { entityIds: [...q.faceIds(), ...q.edgeIds()] }), 'erasing everything');
            equal(q.counts().faceCount, 0, 'faces of the emptied model');
            const { became } = accepted(await K.insert(used, { other }), 'insert into the emptied model');
            const was = new Map(became.faces.map((b) => [b.face, b.from[0]]));
            equal(
                q
                    .faceIds()
                    .map((id) => was.get(id) ?? id)
                    .sort(),
                [...faces].sort(),
                'where each face came from',
            );
            for (const model of [fresh, used]) isBox(K, model, 'the box');
            equal(text(K, other), before, 'the other model');
        },
    },
    {
        name: 'offset: an inset without miters leaves one ring and names the inner face first, in a dry run too',
        async run({ K }) {
            for (const distance of [0.5, -0.5]) {
                const model = await sheet(K, 0, 0, 16, 12),
                    q = K.query(model);
                const operands = { mode: 'inset', faceIds: q.faceIds(), distance };
                const dry = accepted(await K.offset(model, operands, { dryRun: true, miters: false }), 'a dry run');
                equal(dry.value.frame.edges.length, 8, 'edges of the dry run');
                const { value } = accepted(await K.offset(model, operands, { miters: false }), 'the inset');
                equal([q.counts().faceCount, q.counts().edgeCount], [2, 8], 'faces and edges');
                const inner = q.face(value.ids[0]),
                    ring = q.face(q.faceIds().find((id) => id !== inner.id));
                equal([inner.holes.length, ring.holes.length], [0, 1], 'holes of the two faces');
                near(
                    [inner.area, ring.area],
                    distance > 0 ? [15 * 11, 16 * 12 - 15 * 11] : [16 * 12, 17 * 13 - 16 * 12],
                    'the areas of the face inside and of the ring',
                );
            }
        },
    },
    {
        name: 'sweep: where the profile was drawn, from the end of the path that is nearest to it, with mitered corners',
        async run({ K }) {
            const model = newModel(K);
            const profile = accepted(
                await K.draw.rectangle(model, { corners: standing([1, 0], [2, 0]) }),
                'the profile',
            );
            const points = [
                [10, 10, 5],
                [0, 10, 5],
                [0, 0, 5],
            ];
            const path = accepted(await K.draw.line(model, { points }), 'the path').value.halfEdgeIds;
            const operands = { profileFaceId: profile.created.faces[0], pathEdgeIds: path };
            accepted(await K.sweep(model, operands, { position: 'keep' }), 'sweep');
            equal(summary(K, model), { faces: 10, edges: 20, vertices: 12, closed: [true], problems: 0 }, 'the solid');
            near(
                [volume(K, model), extent(K, model)].flat(2),
                [17, 1, 0, 0, 10, 9, 1],
                'its volume and extent, beside the path',
            );
        },
    },
    {
        name: 'sweep: a closed path gives one ring, from the run that is nearest to the profile',
        async run({ K }) {
            const model = newModel(K);
            const profile = accepted(
                await K.draw.rectangle(model, { corners: standing([5, 8], [5, 9]) }),
                'the profile',
            );
            const points = [
                [0, 0, 5],
                [0, 10, 5],
                [10, 10, 5],
                [10, 0, 5],
            ];
            const path = accepted(await K.draw.line(model, { points, closed: true }), 'the path');
            accepted(await K.erase(model, { entityIds: path.created.faces }), 'erasing the face inside the path');
            const operands = { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds };
            accepted(await K.sweep(model, operands, { position: 'keep' }), 'sweep');
            // four walls of four sides each: nothing is left of the place where the profile was
            equal(summary(K, model), { faces: 16, edges: 32, vertices: 16, closed: [true], problems: 0 }, 'the ring');
            near(
                [volume(K, model), extent(K, model)].flat(2),
                [28, 1, 1, 0, 9, 9, 1],
                'its volume and extent, inside the path',
            );
        },
    },

    /* ── Ids, lineage and saved models ── */
    {
        name: 'a clone and a loaded model keep every id, and live apart from their source',
        async run({ K }) {
            const model = await box432(K),
                before = text(K, model);
            for (const copy of [model.clone(), reloaded(K, model)]) {
                equal(text(K, copy), before, 'the copy');
                accepted(
                    await K.offset(copy, { mode: 'push', faceIds: [top(K, copy)], distance: 1 }),
                    'a push of the copy',
                );
                equal(text(K, model), before, 'the source after an edit of the copy');
            }
        },
    },
    {
        name: 'the saved form is plain JSON with a dated format',
        async run({ K }) {
            const saved = K.saveModel(await box432(K));
            equal([K.MESH_FORMAT_VERSION, saved.formatVersion], ['2026-05-06', '2026-05-06'], 'the date of the format');
            equal(JSON.parse(JSON.stringify(saved)), saved, 'the saved form after a trip through JSON');
        },
    },
    {
        name: 'lineage: a push names its faces as kept, a dividing line splits, erasing it merges',
        async run({ K }) {
            const model = await box432(K),
                q = K.query(model),
                face = top(K, model);
            const push = accepted(await K.offset(model, { mode: 'push', faceIds: [face], distance: 1 }), 'a push');
            equal(
                [push.created, push.removed].map((e) => [e.vertices.length, e.halfEdges.length, e.faces.length]),
                [
                    [0, 0, 0],
                    [0, 0, 0],
                ],
                'what a push created and removed',
            );
            ok(push.became.faces.length && push.became.faces.every((b) => b.kind === 'kept'), 'a push keeps its faces');

            const line = accepted(
                await K.draw.line(model, {
                    points: [
                        [2, 0, 3],
                        [2, 3, 3],
                    ],
                }),
                'a dividing line',
            );
            const [half] = line.created.faces;
            equal(
                line.became.faces.map((b) => [b.kind, b.face, b.from]).sort(),
                [
                    ['kept', face, [face]],
                    ['split', half, [face]],
                ],
                'the pieces of a divided face',
            );

            const erased = accepted(await K.erase(model, { entityIds: line.value.halfEdgeIds }), 'erasing the line');
            equal(
                erased.became.faces.map((b) => [b.kind, b.face, [...b.from].sort()]),
                [['merged', face, [face, half].sort()]],
                'the joined face',
            );
            equal([erased.removed.faces, q.kindOf(half)], [[half], null], 'the half that went');
        },
    },
    {
        name: 'lineage: a Boolean names the faces of the other model it used',
        async run({ K }) {
            const wall = await box(K, 0, 0, 6, 0.3, 0, 3),
                before = K.query(wall).faceIds();
            const cutter = await box(K, 2, -1, 3, 1, 1, 1),
                theirs = new Set(K.query(cutter).faceIds());
            const cut = accepted(await K.subtract(wall, { other: cutter }), 'a window cut');
            equal(
                cut.became.faces.map((b) => [b.kind, b.fromOther.length, theirs.has(b.fromOther[0])]),
                Array(4).fill(['made', 1, true]),
                'the four sides of the window',
            );
            ok(
                before.every((id) => K.query(wall).kindOf(id) === 'face'),
                'the wall keeps its own six faces',
            );

            // a copy brings the ids of its source, so the united model must give new ones
            const model = await box(K, 0, 0, 2, 2, 0, 2),
                copy = model.clone();
            accepted(await K.move(copy, { matrix: shift(5, 0, 0) }), 'moving the copy');
            accepted(await K.unite(model, { other: copy }), 'uniting the copy');
            equal(new Set(K.query(model).faceIds()).size, 12, 'different face ids after uniting a copy');
        },
    },

    /* ── What the queries answer ── */
    {
        name: 'vertex: names every edge that ends at a corner, a loose line too, by the ids that edgeIds gives',
        async run({ K }) {
            const model = await box432(K),
                q = K.query(model),
                [corner] = q.face(top(K, model)).outline,
                [x, y, z] = q.position(corner);
            accepted(
                await K.draw.line(model, {
                    points: [
                        [x, y, z],
                        [x, y, z + 1],
                    ],
                }),
                'a line up from the corner',
            );
            const there = [...q.vertex(corner).edgeIds],
                ends = (id) => [q.edge(id).start, q.edge(id).end];
            equal(
                there.sort(),
                q
                    .edgeIds()
                    .filter((id) => ends(id).includes(corner))
                    .sort(),
                'the edges',
            );
            equal([there.length, there.filter((id) => q.edge(id).wire).length], [4, 1], 'all and loose ones');
            equal(q.vertex('nothing-has-this-id') ?? null, null, 'an unknown corner');
        },
    },
    {
        name: 'queries of a box: counts, records, positions, bodies and measures',
        async run({ K }) {
            const model = await box432(K),
                q = K.query(model),
                face = top(K, model);
            equal(q.counts(), { faceCount: 6, edgeCount: 12, vertexCount: 8 }, 'counts');
            equal([q.faceIds().length, q.edgeIds().length, q.vertexIds().length], [6, 12, 8], 'ids');
            equal(
                [face, q.edgeIds()[0], q.vertexIds()[0], 'nothing-has-this-id'].map((id) => q.kindOf(id)),
                ['face', 'edge', 'vertex', null],
                'kinds',
            );
            const f = q.face(face);
            equal(
                [f.flat, f.normal, f.outline.length, f.holes, f.edgeIds.length],
                [true, UP, 4, [], 4],
                'the top face',
            );
            near(f.area, 12, 'its area');
            near(
                f.outline.map((v) => q.position(v)[2]),
                [2, 2, 2, 2],
                'the height of its corners',
            );
            for (const id of f.edgeIds.map((half) => q.edgeIdOf(half))) {
                const e = q.edge(id);
                equal(
                    [
                        e.curve,
                        e.wire,
                        e.faceIds.length,
                        e.faceIds.includes(face),
                        f.outline.includes(e.start),
                        f.outline.includes(e.end),
                    ],
                    ['line', false, 2, true, true, true],
                    'an edge of the top face',
                );
                near(
                    q.edgeLength(id),
                    Math.hypot(...q.position(e.end).map((v, i) => v - q.position(e.start)[i])),
                    'its length',
                );
            }
            equal(q.edgeIdOf('nothing-has-this-id') ?? null, null, 'the edge of an unknown half-edge');
            const [body] = q.bodies();
            equal(
                [q.bodies().length, body.closed, body.faceIds.length, body.edgeIds.length],
                [1, true, 6, 12],
                'bodies',
            );
            equal(
                [q.bodyOf(face), q.bodyOf(f.edgeIds[0])].map((b) => b.faceIds.length),
                [6, 6],
                'the body of a face and of an edge',
            );
            const lone = K.query(await sheet(K, 0, 0, 4, 3));
            equal(
                [q.bodyOf(face).closed, lone.bodyOf(lone.faceIds()[0]).closed],
                [true, false],
                'whether the body of a face is closed, for a box and a lone face',
            );
            const all = q.massProperties(),
                one = q.massProperties({ faceIds: [face] });
            near([all.volume, all.area, one.area], [24, 52, 12], 'volume and areas');
            const box = q.bounds();
            near([...box.min, ...box.max], [0, 0, 0, 4, 3, 2], 'the lowest and the highest corner of the box');
            equal(K.query(newModel(K)).bounds(), null, 'an empty model has none');
        },
    },
    {
        name: 'queries: an outline and its holes are listed apart, and a hole is outside its face',
        async run({ K }) {
            const model = await sheet(K, 0, 0, 10, 10),
                q = K.query(model);
            accepted(await K.draw.rectangle(model, { corners: rect(3, 3, 7, 7) }), 'an inner square');
            const ring = q.faceIds().find((id) => q.face(id).holes.length);
            equal(
                [
                    q.counts().faceCount,
                    q.face(ring).outline.length,
                    q.face(ring).holes.map((h) => h.length),
                    q.face(ring).edgeIds.length,
                ],
                [2, 4, [4], 8],
                "faces, and the ring's outline, holes and edges",
            );
            equal(
                [
                    [1, 1, 0],
                    [5, 5, 0],
                    [20, 20, 0],
                ].map((p) => q.classifyPointOnFace(ring, p)),
                ['inside', 'outside', 'outside'],
                'points on the ring, in its hole and beyond it',
            );
            const numbers = q.faceTriangles(ring),
                middles = [];
            for (let at = 0; at < numbers.length; at += 9)
                middles.push([0, 1, 2].map((i) => (numbers[at + i] + numbers[at + i + 3] + numbers[at + i + 6]) / 3));
            equal(numbers.length, 8 * 9, 'the coordinates of the triangles of the ring');
            equal(
                middles.map((p) => q.classifyPointOnFace(ring, p)),
                middles.map(() => 'inside'),
                'the middle of each triangle',
            );
        },
    },
    {
        name: 'queries: a point is in a solid, out of it or on its surface, and a face has an area and a centroid without its holes',
        async run({ K }) {
            const q = K.query(await box432(K));
            /** @type {[number, number, number][]} */
            const points = [
                [2, 1, 1],
                [2, 1, 3],
                [0, 0, 0],
                [2, 0, 0],
                [2, 1, 2],
                [2, 1, 2.0001],
                [2, 1, 1.9999],
            ];
            equal(
                points.map((p) => q.classifyPointInBody(p)),
                ['in', 'out', 'on', 'on', 'on', 'out', 'in'],
                'points within, beyond, on a corner, an edge and a face, and a tenth of a millimeter from that face',
            );
            const model = await sheet(K, 0, 0, 4, 4);
            accepted(await K.draw.rectangle(model, { corners: rect(2, 1, 3, 3) }), 'a hole that is off the middle');
            const r = K.query(model),
                ring = r.faceIds().find((id) => r.face(id).holes.length),
                { area, areaCentroid } = r.massProperties({ faceIds: [ring] });
            near([area, ...areaCentroid], [14, (16 * 2 - 2 * 2.5) / 14, 2, 0], 'the area and the centroid of the ring');
        },
    },
    {
        name: 'pickFace: the first face along a ray, or nothing',
        async run({ K }) {
            const model = await box432(K),
                q = K.query(model);
            const hit = q.pickFace([1, 1, 10], [0, 0, -1]);
            equal(hit.faceId, top(K, model), 'the face');
            near(hit.point, [1, 1, 2], 'the point');
            equal(q.pickFace([20, 20, 10], [0, 0, -1]) ?? null, null, 'a ray that misses');
        },
    },
    {
        name: 'a cylinder: its wall is curved, has a normal at each point, and unrolls exactly',
        async run({ K }) {
            const model = await cylinder(K),
                q = K.query(model);
            equal([summary(K, model).faces, summary(K, model).closed], [3, [true]], 'faces and bodies');
            near(volume(K, model), 3 * Math.PI, 'its volume');
            const wall = q.faceIds().find((id) => !q.face(id).flat);
            equal([q.face(wall).normal, typeof q.face(wall).surface], [null, 'string'], 'the record of the wall');
            const hit = q.pickFace([5, 0, 1], [-1, 0, 0]);
            equal(hit.faceId, wall, 'the face a level ray meets');
            near(
                [hit.point, q.tangentPlane(wall, hit.point).normal],
                [
                    [1, 0, 1],
                    [1, 0, 0],
                ],
                'where, and the normal there',
            );
            for (const id of q.faceIds())
                equal(q.develop(id, { exactOnly: true }).ok, true, 'whether a face unrolls flat');
        },
    },
    {
        name: 'a stretched cylinder has ellipses with a center for its edges',
        async run({ K }) {
            const model = await cylinder(K),
                q = K.query(model);
            accepted(
                await K.transformEntities(
                    model,
                    { entityIds: q.faceIds(), matrix: matrix([2, 1, 1]) },
                    { bend: 'fold', imprint: false },
                ),
                'a stretch',
            );
            const ellipses = q
                .edgeIds()
                .map((id) => q.edgeCurve(id))
                .filter((c) => c.kind === 'ellipse');
            near(
                ellipses.map((c) => c.center).sort((a, b) => a[2] - b[2]),
                [
                    [0, 0, 0],
                    [0, 0, 3],
                ],
                'the centers of the ellipses',
            );
        },
    },
    {
        name: 'develop: a wall that curves two ways does not unroll exactly',
        async run({ K }) {
            // a round bar along an arc
            const model = newModel(K),
                q = K.query(model);
            const profile = accepted(
                await K.draw.circle(model, { center: [0, 0, 0], radius: 0.5, normal: [0, 1, 0] }),
                'the profile',
            );
            accepted(
                await K.draw.arcTwoPoint(model, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 2, 0] }),
                'the path',
            );
            accepted(await K.sweep(model, { profileFaceId: profile.created.faces[0], pathEdgeIds: wires(q) }), 'sweep');
            const walls = q.faceIds().filter((id) => !q.face(id).flat);
            ok(
                walls.length && walls.every((id) => q.develop(id, { exactOnly: true }).ok === false),
                'a wall of the bar unrolls',
            );
        },
    },
    {
        name: 'validate: names what is wrong with a model',
        async run({ K }) {
            // no call in this suite leaves a broken model, so a sound box is held to the rule for a void, which it breaks
            const model = await box432(K);
            equal(
                [K.validate(model).problems.length, K.validate(model, { sign: '-1' }).problems.length],
                [0, 1],
                'problems of a box, as a solid and as a void',
            );
        },
    },

    /* ── What the display and the exports read ── */
    {
        name: 'tessellate: triangles by face id and polylines by edge id, also in a dry run',
        async run({ K }) {
            const options = { curvature: false, faceDebug: false },
                model = await cylinder(K),
                q = K.query(model);
            const dry = accepted(
                await K.offset(model, { mode: 'push', faceIds: [top(K, model)], distance: 1 }, { dryRun: true }),
                'a dry run',
            );
            for (const [frame, height] of [
                [K.tessellate(model).frame(options), 3],
                [dry.value.frame, 4],
            ]) {
                equal(frame.faces.map((f) => f.face.id).sort(), q.faceIds().sort(), 'the faces drawn');
                equal(frame.edges.map((e) => e.id).sort(), q.edgeIds().sort(), 'the edges drawn');
                const up = frame.faces.find((f) => f.face.id === top(K, model));
                near(
                    Array.from(up.normals).slice(0, up.triangleVertexCount * 3),
                    Array(up.triangleVertexCount).fill(UP).flat(),
                    'the normals of the top',
                    1e-6,
                );
                let z = 0;
                for (const f of frame.faces) {
                    ok(
                        f.triangleVertexCount > 0 && f.triangleVertexCount % 3 === 0,
                        'a face is drawn as whole triangles',
                    );
                    ok(
                        f.positions.length >= f.triangleVertexCount * 3
                            && f.normals.length >= f.triangleVertexCount * 3,
                        'three numbers for each position and normal',
                    );
                    for (let i = 2; i < f.triangleVertexCount * 3; i += 3) z = Math.max(z, f.positions[i]);
                }
                near(z, height, 'the height drawn', 1e-6);
                equal(
                    frame.edges
                        .map((e) => [e.curved, e.startId === e.endId, typeof e.soft, e.points.length % 3])
                        .sort(),
                    [
                        [false, false, 'boolean', 0],
                        [true, true, 'boolean', 0],
                        [true, true, 'boolean', 0],
                    ],
                    'the edges: two circles and a line',
                );
            }
        },
    },
    {
        name: 'paperModel and paperPdf: faces laid flat on a sheet, as a PDF',
        async run({ K }) {
            const model = await box432(K);
            const paper = K.paperModel(model, K.query(model).faceIds(), {
                paper: { size: 'A3', orientation: 'landscape' },
            });
            equal(
                paper.pages.map((p) => [p.width, p.height]),
                [[420, 297]],
                'the pages, in millimeters',
            );
            const pdf = K.paperPdf(paper, 'Flat pattern');
            ok(pdf.startsWith('%PDF-') && pdf.trimEnd().endsWith('%%EOF'), 'the text of a PDF file');
        },
    },
    {
        name: 'writeStep: each model a solid with its faces, in meters',
        async run({ K, writeStep }) {
            const { ok: written, text: step } = writeStep(
                [
                    { model: await box432(K), name: 'Box' },
                    { model: await cylinder(K), name: 'Post' },
                ],
                { name: 'plumbline-model' },
            );
            equal(written, true, 'writing');
            ok(
                step.startsWith('ISO-10303-21;') && step.trimEnd().endsWith('END-ISO-10303-21;'),
                'the text of a STEP file',
            );
            const count = (word) => step.split(word).length - 1;
            equal(
                [count('MANIFOLD_SOLID_BREP('), count('ADVANCED_FACE('), count('SI_UNIT($,.METRE.)')],
                [2, 9, 1],
                'solids, faces, and the unit',
            );
        },
    },
];
