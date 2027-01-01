// One probe per row of the workaround register, docs/architecture/kernel-workarounds.md, in its order.
// A probe asserts the kernel behavior its row describes, so it fails when the workaround is no longer needed.
// Then retire the workaround and its row, or correct the row and the probe when the kernel only behaves differently.
// Never loosen a probe to make an upgrade pass.
import { accepted, equal, near, ok, refused } from './check.mjs';
import {
    box,
    box432,
    extent,
    isBox,
    matrix,
    newModel,
    quietly,
    rect,
    reloaded,
    sheet,
    summary,
    text,
    volume,
    wires,
} from './shapes.mjs';

/** The names of everything a caller of the kernel can call. */
const callable = (K) => [...Object.keys(K), ...Object.keys(K.draw).map((name) => `draw.${name}`)];

/** Edges that join a corner made by this result to one that was there before. */
function cornerEdges(q, result) {
    const fresh = new Set(result.created.vertices);
    return q.edgeIds().filter((id) => {
        const e = q.edge(id);
        return fresh.has(e.start) !== fresh.has(e.end);
    });
}

/** A 16 by 12 floor plan: a ring 0.5 wide, and the floor that fills its hole. */
async function ringAndFloor(K) {
    const model = await sheet(K, 0, 0, 16, 12),
        q = K.query(model);
    const inset = accepted(await K.offset(model, { mode: 'inset', faceIds: q.faceIds(), distance: 0.5 }), 'the inset');
    accepted(await K.erase(model, { entityIds: cornerEdges(q, inset) }), 'erasing the corner edges');
    const ring = q.faceIds().find((id) => q.face(id).holes.length),
        floor = q.faceIds().find((id) => id !== ring);
    equal(q.counts().faceCount, 2, 'the ring and the floor');
    return { model, q, ring, floor };
}
async function cutWindow(K, model) {
    const outline = accepted(
        await K.draw.rectangle(model, {
            corners: [
                [4, 0, 2],
                [7, 0, 2],
                [7, 0, 6],
                [4, 0, 6],
            ],
        }),
        'a window outline',
    );
    return K.offset(model, { mode: 'push', faceIds: [outline.created.faces[0]], distance: -0.5 });
}

const probe = (row, behavior, run) => ({ row, name: `register row ${row}: ${behavior}`, run });

export const probes = [
    probe(
        1,
        'a push beside a flat face, in a hole or next to it, leaves an open shell, and a later cut is refused',
        async ({ K }) => {
            const filled = await ringAndFloor(K);
            const push = accepted(
                await K.offset(filled.model, { mode: 'push', faceIds: [filled.ring], distance: 8 }),
                'the push',
            );
            equal(
                [push.notices.length, summary(K, filled.model).closed],
                [0, [false]],
                'notices, and whether the walls are closed',
            );
            equal(volume(K, filled.model), null, 'the volume of the walls');
            await quietly(async () => refused(await cutWindow(K, filled.model), 'cannot-build', 'a window cut'));

            // what the workaround relies on: with the floor out of the model, the same push closes
            const empty = await ringAndFloor(K);
            accepted(await K.erase(empty.model, { entityIds: [empty.floor] }), 'erasing the floor');
            accepted(await K.offset(empty.model, { mode: 'push', faceIds: [empty.ring], distance: 8 }), 'the push');
            equal(summary(K, empty.model).closed, [true], 'whether the walls are closed without the floor');
            near(volume(K, empty.model), 216, 'the volume without the floor');
            accepted(await cutWindow(K, empty.model), 'a window cut');
            near(volume(K, empty.model), 210, 'the volume after the cut');

            // one half of a divided rectangle, and the same with the other half out of the model
            for (const [alone, closed, size] of [
                [false, false, null],
                [true, true, 18],
            ]) {
                const model = await sheet(K, 0, 0, 4, 3),
                    q = K.query(model);
                const points = [
                    [2, 0, 0],
                    [2, 3, 0],
                ];
                accepted(await K.draw.line(model, { points }), 'the dividing line');
                const [half, other] = q.faceIds();
                const rest = q.edgeIds().filter((id) => q.edge(id).faceIds.every((f) => f === other));
                if (alone) accepted(await K.erase(model, { entityIds: [other, ...rest] }), 'erasing the other half');
                accepted(await K.offset(model, { mode: 'push', faceIds: [half], distance: 3 }), 'the push of a half');
                equal(summary(K, model).closed, [closed], 'whether the half is closed');
                if (closed) near(volume(K, model), size, 'the volume of the half');
                else equal(volume(K, model), size, 'the volume of the half');
            }
        },
    ),

    probe(2, 'sweep centers the profile on the path at the mean of its corners, and mirrors it', async ({ K }) => {
        // corners whose mean, (1.25, 1), is neither the middle of the profile's extent nor its center of area
        const model = newModel(K),
            q = K.query(model);
        const profile = accepted(
            await K.draw.line(model, {
                points: [
                    [0, 0, 0],
                    [4, 0, 0],
                    [1, 0, 2],
                    [0, 0, 2],
                ],
                closed: true,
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
        accepted(
            await K.sweep(model, { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds }),
            'sweep',
        );
        isBox(K, model, 'a solid with four sides');
        near(volume(K, model), 50, 'its volume');
        // drawn from 0 to 4 across and 0 to 2 up
        near(
            extent(K, model),
            [
                [-1.25, 0, -1],
                [2.75, 10, 1],
            ],
            'its extent',
        );
        // drawn with the long side at the bottom
        near(
            q
                .vertexIds()
                .map((id) => q.position(id))
                .filter((p) => p[0] > 2)
                .map((p) => p[2]),
            [1, 1],
            'the height of the long side',
        );
    }),

    probe(3, 'sweep refuses a closed path', async ({ K }) => {
        const model = newModel(K);
        const profile = accepted(
            await K.draw.rectangle(model, {
                corners: [
                    [-0.5, 0, 0],
                    [0.5, 0, 0],
                    [0.5, 0, 1],
                    [-0.5, 0, 1],
                ],
            }),
            'the profile',
        );
        const loop = accepted(
            await K.draw.line(model, {
                points: [
                    [0, 0, 5],
                    [0, 10, 5],
                    [10, 10, 5],
                    [10, 0, 5],
                ],
                closed: true,
            }),
            'the path',
        );
        accepted(await K.erase(model, { entityIds: loop.created.faces }), 'erasing the face inside the path');
        const before = text(K, model);
        equal(wires(K.query(model)).length, 4, 'loose edges of the path');
        refused(
            await K.sweep(model, { profileFaceId: profile.created.faces[0], pathEdgeIds: loop.value.halfEdgeIds }),
            'path-not-open-chain',
            'sweep along a closed path',
        );
        equal(text(K, model), before, 'the model');

        // what the workaround relies on: two open halves that meet face to face unite into one ring
        const halves = [];
        for (const y of [10, 0]) {
            const half = newModel(K);
            const across = accepted(
                await K.draw.rectangle(half, {
                    corners: [
                        [-0.5, 5, -0.5],
                        [0.5, 5, -0.5],
                        [0.5, 5, 0.5],
                        [-0.5, 5, 0.5],
                    ],
                }),
                'the profile',
            );
            const run = accepted(
                await K.draw.line(half, {
                    points: [
                        [0, 5, 0],
                        [0, y, 0],
                        [10, y, 0],
                        [10, 5, 0],
                    ],
                }),
                'half the path',
            );
            accepted(
                await K.sweep(half, { profileFaceId: across.created.faces[0], pathEdgeIds: run.value.halfEdgeIds }),
                'sweep along half the path',
            );
            halves.push(half);
        }
        accepted(await K.unite(halves[0], { other: halves[1] }), 'uniting the halves');
        equal(
            [summary(K, halves[0]).closed, summary(K, halves[0]).problems],
            [[true], 0],
            'bodies and problems of the ring',
        );
        near(volume(K, halves[0]), 40, 'the volume of the ring');
    }),

    probe(4, 'an inset adds edges from the old corners to the new ones', async ({ K }) => {
        const model = await sheet(K, 0, 0, 16, 12),
            q = K.query(model);
        const operands = { mode: 'inset', faceIds: q.faceIds(), distance: 0.5 };
        // the preview hides them by the corners a dry run says it would make
        const dry = accepted(await K.offset(model, operands, { dryRun: true }), 'a dry run of the inset'),
            fresh = new Set(dry.created.vertices);
        const { edges } = dry.value.frame;
        equal(
            [fresh.size, edges.length, edges.filter((e) => fresh.has(e.startId) !== fresh.has(e.endId)).length],
            [4, 12, 4],
            'new corners, edges and corner edges of a dry run',
        );
        const inset = accepted(await K.offset(model, operands), 'the inset');
        equal(
            [cornerEdges(q, inset).length, q.counts().faceCount, q.counts().edgeCount],
            [4, 5, 12],
            'corner edges, faces and edges',
        );
        // what the workaround relies on: without them one ring is left, and the result named the inner face first
        accepted(await K.erase(model, { entityIds: cornerEdges(q, inset) }), 'erasing the corner edges');
        equal(
            q
                .faceIds()
                .map((id) => q.face(id).holes.length)
                .sort(),
            [0, 1],
            'holes of the two faces left',
        );
        near(q.face(inset.value.ids[0]).area, 15 * 11, 'the area of the inner face');
    }),

    probe(
        5,
        'a closed outline touching a solid at one corner succeeds without a face, and without a notice',
        async ({ K }) => {
            const outline = { points: rect(4, 3, 7, 5, 2), closed: true };
            for (const [name, draw] of /** @type {[string, (m: any) => any][]} */ ([
                ['a rectangle', (m) => K.draw.rectangle(m, { corners: outline.points })],
                ['a closed line', (m) => K.draw.line(m, outline)],
            ])) {
                const model = await box432(K),
                    q = K.query(model);
                const r = accepted(await draw(model), name);
                equal(
                    [r.created.faces.length, r.created.halfEdges.length, r.notices.length],
                    [0, 8, 0],
                    `faces, half-edges and notices of ${name} at a corner`,
                );
                equal([q.counts().faceCount, wires(q).length], [6, 4], 'faces and loose edges of the model');
                const alone = accepted(await draw(newModel(K)), name);
                equal(alone.created.faces.length, 1, `faces of ${name} in a model of its own`);
            }
        },
    ),

    probe(6, 'no verb copies geometry between models, and a Boolean refuses an open body or a wire', async ({ K }) => {
        equal(
            callable(K).filter((name) => /cop(y|ie)|clone|duplic|extract|transfer|transplant|paste/i.test(name)),
            [],
            'verbs that copy',
        );
        const model = await box432(K),
            before = text(K, model);
        const open = await sheet(K, 1, 1, 3, 2, 1),
            loose = newModel(K);
        accepted(
            await K.draw.line(loose, {
                points: [
                    [0, 0, 0],
                    [1, 1, 1],
                ],
            }),
            'a loose edge',
        );
        refused(await K.unite(model, { other: open }), 'exact-refused', 'uniting a sheet with a box');
        refused(await K.unite(model, { other: loose }), 'unsupported-input', 'uniting a loose edge with a box');
        refused(await K.unite(open, { other: model }), 'exact-refused', 'uniting a box with a sheet');
        equal(text(K, model), before, 'the box');
    }),

    probe(7, 'no verb sets the color of a face, though the kernel carries one', async ({ K }) => {
        equal(
            callable(K).filter((name) => /colou?r|attribut|tag|paint|material|appearance/i.test(name)),
            [],
            'verbs that set a color',
        );
        const model = await box432(K),
            q = K.query(model);
        ok(
            q.faceIds().every((id) => (q.face(id).color ?? null) === null),
            'a new face has no color',
        );
        // the only way in is the saved form
        const saved = JSON.parse(JSON.stringify(K.saveModel(model)));
        const top = q.faceIds().find((id) => q.face(id).normal[2] > 0.999);
        saved.mesh.faces.find((f) => f.id === top).color = '#c96f4a';
        const painted = accepted(K.loadModel(saved, { tolerances: 'keep' }), 'a saved model with a color').model;
        accepted(
            await K.draw.line(painted, {
                points: [
                    [2, 0, 2],
                    [2, 3, 2],
                ],
            }),
            'a line across the painted face',
        );
        const p = K.query(painted);
        equal(
            p
                .faceIds()
                .map((id) => p.face(id).color)
                .filter(Boolean),
            ['#c96f4a', '#c96f4a'],
            'the colors of the two halves',
        );
    }),

    probe(8, 'a clone and a loaded model have histories of their own, of 50 steps', async ({ K }) => {
        const drawSixty = async (model) => {
            for (let i = 0; i < 60; i++)
                accepted(
                    await K.draw.line(model, {
                        points: [
                            [i, 10, 0],
                            [i + 0.5, 10, 0],
                        ],
                    }),
                    'a line',
                );
        };
        const undoAll = (model) => {
            let n = 0;
            while (K.undo(model)) n++;
            return n;
        };
        const model = await box432(K);
        const copies = [model.clone(), reloaded(K, model)];
        equal(
            copies.map((copy) => K.undo(copy)),
            [false, false],
            'undo on a clone and on a loaded model',
        );
        for (const copy of copies) {
            await drawSixty(copy);
            equal(undoAll(copy), 50, 'steps a copy can undo of 60');
        }
        // the model keeps the 400 steps it was made with, and none of its copies' steps
        await drawSixty(model);
        equal(undoAll(model), 61, 'steps the model can undo of 61');
    }),

    probe(9, 'unite refuses an empty model', async ({ K }) => {
        const empty = newModel(K);
        refused(
            await K.unite(empty, { other: await box432(K) }),
            'unsupported-input',
            'uniting a box into an empty model',
        );
        equal(summary(K, empty).faces, 0, 'faces of the empty model');
    }),

    probe(10, 'move accepts only rotation and translation, and transformEntities refuses a mirror', async ({ K }) => {
        const model = await box(K, 0, 0, 4, 3, 0, 2),
            q = K.query(model),
            before = text(K, model);
        const all = (scale) =>
            K.transformEntities(
                model,
                { entityIds: q.faceIds(), matrix: matrix(scale) },
                { bend: 'fold', imprint: false },
            );
        refused(await K.move(model, { matrix: matrix([2, 1, 1]) }), 'not-rigid', 'a stretch with move');
        refused(await K.move(model, { matrix: matrix([-1, 1, 1]) }), 'not-rigid', 'a mirror with move');
        refused(await all([-1, 1, 1]), 'reflects', 'a mirror with transformEntities');
        equal(text(K, model), before, 'the model');
        accepted(await all([2, 1, 1]), 'a stretch with transformEntities');
        near(volume(K, model), 48, 'the volume after the stretch');
    }),
];
