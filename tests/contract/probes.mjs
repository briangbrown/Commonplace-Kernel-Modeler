// One probe per live row of the workaround register, docs/architecture/kernel-workarounds.md, in its order.
// A probe asserts the kernel behavior its row describes, so it fails when the workaround is no longer needed.
// Then retire the workaround and its row, or correct the row and the probe when the kernel only behaves differently.
// Never loosen a probe to make an upgrade pass.
import { accepted, equal, near, refused } from './check.mjs';
import {
    box,
    box432,
    cylinder,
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

/** A 16 by 12 floor plan: a ring 0.5 wide, and the floor that fills its hole. */
async function ringAndFloor(K) {
    const model = await sheet(K, 0, 0, 16, 12),
        q = K.query(model);
    accepted(
        await K.offset(model, { mode: 'inset', faceIds: q.faceIds(), distance: 0.5 }, { miters: false }),
        'the inset',
    );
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

/** Walls 1 thick around a floor that stays joined to them, as Push/Pull leaves both. */
async function room(K, width, depth, height) {
    const model = await sheet(K, 0, 0, width, depth),
        q = K.query(model),
        inner = rect(1, 1, width - 1, depth - 1);
    accepted(await K.draw.rectangle(model, { corners: inner }), 'the inside of the walls');
    const ring = q.faceIds().find((id) => q.face(id).holes.length),
        distance = height * q.face(ring).normal[2];
    accepted(await K.offset(model, { mode: 'wall', faceIds: [ring], distance }), 'the walls');
    return model;
}
/** The level faces at the ground that look up. */
const floors = (q) =>
    q.faceIds().filter((id) => {
        const { flat, normal, outline } = q.face(id);
        return flat && normal[2] > 0.5 && outline.every((v) => Math.abs(q.position(v)[2]) < 1e-9);
    });
const areas = (q) =>
    floors(q)
        .map((id) => q.face(id).area)
        .sort((a, b) => a - b);
/** How many lines have the same two ends as another one. */
function doubled(q) {
    const ends = q.edgeIds().map((id) =>
        [q.edge(id).start, q.edge(id).end]
            .map((v) => q.position(v).map((x) => x.toFixed(6)))
            .sort()
            .join(' ~ '),
    );
    return ends.length - new Set(ends).size;
}
/** Move all that lies in the plane z = 0 a little away from it and back, by a stretch or by a shift. */
async function lifted(
    K,
    model,
    [out, back] = [matrix([1, 1, 2], [0, 0, 2 ** -10]), matrix([1, 1, 0.5], [0, 0, -(2 ** -11)])],
) {
    const q = K.query(model),
        isLevel = (id) => q.face(id).flat && q.face(id).outline.every((v) => Math.abs(q.position(v)[2]) < 1e-9),
        entityIds = q.faceIds().filter(isLevel),
        away = await K.transformEntities(model, { entityIds, matrix: out }, { bend: 'fold', imprint: false });
    accepted(away, 'the way out');
    const left = entityIds.filter((id) => q.kindOf(id));
    accepted(await K.transformEntities(model, { entityIds: left, matrix: back }, { bend: 'fold' }), 'the way back');
}
/** How many faces have another one at every edge, and how many have an edge of their own. */
const floorParts = (K, model) => {
    const q = K.query(model),
        beside = (id) => q.edge(q.edgeIdOf(id)).faceIds.length,
        isFlat = (face) => q.face(face).edgeIds.some((id) => beside(id) < 2),
        flat = q.faceIds().filter(isFlat).length;
    return [q.faceIds().length - flat, flat];
};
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

            // and what the workaround does now: the mode `wall` closes the half, and is refused beside a solid
            const floor = await sheet(K, 0, 0, 4, 3),
                q = K.query(floor);
            for (const x of [1, 2]) {
                const points = [
                    [x, 0, 0],
                    [x, 3, 0],
                ];
                accepted(await K.draw.line(floor, { points }), 'a dividing line');
            }
            const wall = (x) => {
                const { faceId } = q.pickFace([x, 1, 9], [0, 0, -1]);
                return K.offset(floor, {
                    mode: 'wall',
                    faceIds: [faceId],
                    distance: 3 * Math.sign(q.face(faceId).normal[2]),
                });
            };
            accepted(await wall(0.5), 'the first wall');
            equal(floorParts(K, floor), [6, 2], 'faces of the solid, and flat ones beside it');
            refused(await wall(1.5), 'cannot-build', 'a wall beside the solid');
        },
    ),

    probe(2, 'after a slight bend, sweep leaves the last end off square, and refuses a closed path', async ({ K }) => {
        const sweptAlong = async (points, closed) => {
            const model = newModel(K);
            const across = [
                [3, 0, 0],
                [3, 1, 0],
                [3, 1, 1],
                [3, 0, 1],
            ];
            const profile = accepted(await K.draw.rectangle(model, { corners: across }), 'the profile');
            const path = accepted(await K.draw.line(model, { points, closed }), 'the path');
            if (closed) accepted(await K.erase(model, { entityIds: path.created.faces }), 'erasing the face inside');
            const operands = { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds };
            return { model, result: await K.sweep(model, operands, { position: 'keep' }) };
        };
        // how far the last end of a 1 wide solid leans along X, where the last run rises by `bend` on 10
        const lean = async (bend) => {
            const points = [
                [3, 0, 5],
                [13, 0, 5],
                [23, bend, 5],
            ];
            const { model, result } = await sweptAlong(points, false);
            accepted(result, 'sweep along a bent path');
            const q = K.query(model),
                ends = q.vertexIds().map((id) => q.position(id)[0]);
            return Math.max(...ends) - Math.min(...ends.filter((x) => x > 18));
        };
        near(
            await lean(0.1),
            0.1 / Math.hypot(10, 0.1),
            'the lean after a bend of half a degree, square to the last run',
        );
        near(await lean(0.01), 0, 'the lean after a bend of 0.06 degrees, square to the run before');

        const around = (bend) => [
            [0, 0, 5],
            [10, -bend, 5],
            [20, 0, 5],
            [20, 15, 5],
            [0, 15, 5],
        ];
        accepted((await sweptAlong(around(0.1), true)).result, 'sweep along a closed path with a bend of a degree');
        refused((await sweptAlong(around(0.005), true)).result, 'path-curve-kind', 'and with one of 0.06 degrees');
    }),

    probe(
        5,
        'a closed outline touching a solid at one corner makes no face, and not every verb says so',
        async ({ K }) => {
            const points = rect(4, 3, 7, 5, 2),
                circle = { center: [5, 3, 2], radius: 1, normal: [0, 0, 1] };
            const sideBySide = async (m) => {
                let last;
                for (const [i, p] of points.entries())
                    last = accepted(await K.draw.line(m, { points: [p, points[(i + 1) % 4]] }), 'one side');
                return last;
            };
            for (const [name, draw, says] of /** @type {[string, (m: any) => any, string[]][]} */ ([
                ['a rectangle', (m) => K.draw.rectangle(m, { corners: points }), ['point-touch']],
                ['a closed line', (m) => K.draw.line(m, { points, closed: true }), ['point-touch']],
                ['a line for each side', sideBySide, []],
                ['a circle', (m) => K.draw.circle(m, circle), []],
            ])) {
                const model = await box432(K),
                    q = K.query(model);
                const r = accepted(await draw(model), name);
                equal(
                    [r.created.faces, r.notices.map((n) => n.code)],
                    [[], says],
                    `faces and notices of ${name} at a corner`,
                );
                equal([q.counts().faceCount, wires(q).length], [6, 4], `faces and loose edges of the model, ${name}`);
                const alone = accepted(await draw(newModel(K)), name);
                equal(alone.created.faces.length, 1, `faces of ${name} in a model of its own`);
            }

            // around the bottom of a solid a rectangle makes no face either, and then a tie to one corner makes none
            const model = await box(K, 4, 4, 8, 8, 0, 3),
                q = K.query(model),
                tie = async (from, to) =>
                    accepted(
                        await K.draw.line(model, {
                            points: [
                                [...from, 0],
                                [...to, 0],
                            ],
                        }),
                        'a tie',
                    );
            const around = accepted(await K.draw.rectangle(model, { corners: rect(0, 0, 12, 12, 0) }), 'around');
            equal(around.created.faces, [], 'faces of an outline around a solid');
            equal((await tie([0, 0], [4, 4])).created.faces, [], 'faces with one tie');
            // the workaround: a second one divides it into two faces, which become one without the ties
            equal((await tie([12, 12], [8, 8])).created.faces.length, 2, 'faces with two');
            const ties = q.edgeIds().filter((id) => {
                const [x, y] = q.edgePointAt(id, 0.5);
                return Math.abs(x - y) < 1e-9 && (x < 4 || x > 8);
            });
            accepted(await K.erase(model, { entityIds: ties }), 'erasing the ties');
            const ring = q
                .faceIds()
                .map((id) => q.face(id))
                .filter((f) => f.holes.length);
            equal([ring.length, q.counts().faceCount, wires(q).length], [1, 7, 0], 'the face with its hole');
            near(ring[0].area, 144 - 16, 'its area');
        },
    ),

    probe(
        6,
        'extract keeps a corner where a line ended that stays behind, and erasing that corner can fill a hole',
        async ({ K }) => {
            const sides = (model) => {
                const q = K.query(model);
                return q.faceIds().map((id) => [q.face(id).outline.length, ...q.face(id).holes.map((h) => h.length)]);
            };
            const model = await sheet(K, 0, 0, 4, 3),
                q = K.query(model),
                [face] = q.faceIds();
            const points = [
                [1, 0, 0],
                [1, -2, 0],
            ];
            const line = accepted(await K.draw.line(model, { points }), 'a line that ends on the outline').value
                .halfEdgeIds;
            const extracted = accepted(K.extract(model, { entityIds: [face] }), 'extract').model;
            equal(sides(extracted), [[5]], 'corners of the extracted face');
            // what the workaround does instead
            const clone = model.clone();
            accepted(await K.erase(clone, { entityIds: line }), 'erasing the line from a clone');
            equal(sides(clone), [[4]], 'corners of the face that is left of a clone');

            // the corner cannot always go afterwards: here it is on the hole of a ring, whose floor was divided
            const { model: plan, ring } = await ringAndFloor(K);
            const across = [
                [8, 0.5, 0],
                [8, 11.5, 0],
            ];
            accepted(await K.draw.line(plan, { points: across }), 'a line across the floor');
            const alone = accepted(K.extract(plan, { entityIds: [ring] }), 'extract').model,
                a = K.query(alone);
            equal(sides(alone), [[4, 6]], 'corners of the extracted ring');
            const entityIds = a.vertexIds().filter((id) => a.position(id)[0] === 8);
            accepted(await K.erase(alone, { entityIds }), 'erasing the two corners');
            equal(sides(alone), [[4]], 'corners of the face that is left: the hole is gone');
        },
    ),

    probe(7, 'annotate sets the color of a face, and the kernel carries it through a split', async ({ K }) => {
        const model = await box432(K),
            q = K.query(model);
        const colors = () =>
            q
                .faceIds()
                .map((id) => q.face(id).color ?? null)
                .filter(Boolean);
        equal(colors(), [], 'the colors of a new model');
        const faceIds = [faceToward(q, [0, 0, 1])];
        accepted(await K.annotate(model, { faceIds, color: '#c96f4a' }), 'annotate');
        const points = [
            [2, 0, 2],
            [2, 3, 2],
        ];
        accepted(await K.draw.line(model, { points }), 'a line across the painted face');
        equal(colors(), ['#c96f4a', '#c96f4a'], 'the colors of its two halves');
    }),

    probe(
        8,
        'a clone and a loaded model have histories of their own, of 50 steps if they are given none',
        async ({ K }) => {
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
            const history = () => new K.MeshHistory({ maxStackSize: 400 });
            const given = [
                model.clone({ history: history() }),
                accepted(K.loadModel(K.saveModel(model), { history: history() }), 'a saved model').model,
            ];
            for (const copy of given) {
                await drawSixty(copy);
                equal(undoAll(copy), 60, 'steps a copy can undo of 60, given a history of 400');
            }
            // the model keeps the 400 steps it was made with, and none of its copies' steps
            await drawSixty(model);
            equal(undoAll(model), 61, 'steps the model can undo of 61');
        },
    ),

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

    probe(11, 'erase leaves a point where an erased line went through an erased face', async ({ K }) => {
        const model = await sheet(K, 0, 0, 6, 6),
            q = K.query(model);
        const points = [
            [2, -1, -1],
            [2, 3, -1],
            [2, 3, 3],
            [2, -1, 3],
        ];
        accepted(await K.draw.line(model, { points, closed: true }), 'an upright face through the side of the sheet');
        accepted(await K.erase(model, { entityIds: [...q.faceIds(), ...q.edgeIds()] }), 'erasing everything');
        const { faceCount, edgeCount, vertexCount } = q.counts();
        equal([faceCount, edgeCount, vertexCount], [0, 0, 1], 'faces, edges and corners that are left');
        equal([q.position(q.vertexIds()[0]), q.bodies().length], [[2, 3, 0], 1], 'where it is, and how many bodies');
        // what the workaround does then
        accepted(await K.erase(model, { entityIds: q.vertexIds() }), 'erasing the point');
        equal([q.counts().vertexCount, q.bodies().length], [0, 0], 'corners and bodies that are left');
    }),

    probe(11, 'a push leaves a point where it takes in a corner of an open shape', async ({ K }) => {
        const model = await box(K, 2, 2, 6, 6, 0, 1),
            q = K.query(model);
        const farTop = q.edgeIds().filter((id) => q.edgePointAt(id, 0.5).join() === '4,6,1');
        accepted(await K.erase(model, { entityIds: farTop }), 'opening the box');
        const points = [
            [0, 0, 0],
            [4, 0, 0],
            [4, 4, 0],
            [0, 4, 0],
        ];
        accepted(await K.draw.line(model, { points, closed: true }), 'a floor that reaches into the corner of the box');
        const { faceId } = q.pickFace([1, 1, 9], [0, 0, -1]),
            up = Math.sign(q.face(faceId).normal[2]);
        accepted(await K.offset(model, { mode: 'push', faceIds: [faceId], distance: 3 * up }), 'the push');
        const alone = q.bodies().filter((b) => !b.edgeIds.length);
        equal(
            alone.map((b) => b.vertexIds.map((id) => q.position(id))),
            [[[2, 2, 1]]],
            'the points that no line reaches',
        );
        // what the workaround does then
        const { faceCount, edgeCount } = q.counts();
        accepted(await K.erase(model, { entityIds: alone.flatMap((b) => b.vertexIds) }), 'erasing the point');
        equal(
            [q.counts().faceCount, q.counts().edgeCount, q.bodies().length],
            [faceCount, edgeCount, 1],
            'faces, edges and bodies that are left',
        );
    }),

    probe(12, 'erase leaves a line where three erased faces met', async ({ K }) => {
        const model = await sheet(K, 0, 0, 4, 4),
            q = K.query(model);
        const points = [
            [2, 0, 0],
            [2, 4, 0],
            [2, 4, 3],
            [2, 0, 3],
        ];
        accepted(await K.draw.line(model, { points, closed: true }), 'an upright face across the sheet');
        const named = [...q.faceIds(), ...q.edgeIds()],
            [shared] = q.edgeIds().filter((id) => q.edge(id).faceIds.length > 2);
        const r = accepted(await K.erase(model, { entityIds: named }), 'erasing everything');
        const { faceCount, edgeCount, vertexCount } = q.counts();
        equal([faceCount, edgeCount, vertexCount], [0, 1, 2], 'faces, edges and corners that are left');
        const [left] = q.edgeIds(),
            { start, end } = q.edge(left);
        equal([start, end].map((id) => q.position(id)).sort(), [points[0], points[1]], 'where the line is');
        equal([named.includes(left), r.removed.halfEdges.includes(shared)], [false, true], 'its id, and the old one');
        // what the workaround does then
        accepted(await K.erase(model, { entityIds: [left] }), 'erasing the line');
        equal(Object.values(q.counts()).slice(0, 3), [0, 0, 0], 'faces, edges and corners that are left');
    }),

    probe(12, 'erase takes along a face and a line that become one with a named one', async ({ K }) => {
        // above the ground: on the plane z = 0 the kernel takes the face along, and no line
        const square = (x0, y0, x1, y1) => ({
            corners: [
                [x0, y0, 1],
                [x1, y0, 1],
                [x1, y1, 1],
                [x0, y1, 1],
            ],
        });
        /** Draws a second square. Answers its face and its edges. */
        const withSquare = async (model, x0, y0, x1, y1) => {
            accepted(await K.draw.rectangle(model, square(x0, y0, x1, y1)), 'a second square');
            const q = K.query(model),
                { faceId } = q.pickFace([(x0 + x1) / 2, (y0 + y1) / 2, 9], [0, 0, -1]);
            return { q, face: faceId, edges: q.face(faceId).edgeIds.map((id) => q.edgeIdOf(id)) };
        };
        const inside = await sheet(K, 0, 0, 4, 4, 1);
        {
            const { q, face, edges } = await withSquare(inside, 1, 1, 3, 3),
                left = () => [q.counts().faceCount, q.counts().edgeCount];
            accepted(await K.erase(inside, { entityIds: [face, ...edges] }), 'erasing the inner one with its edges');
            equal(left(), [0, 4], 'faces and edges that are left');
            K.undo(inside);
            // what the workaround does
            accepted(await K.erase(inside, { entityIds: edges }), 'erasing only its edges');
            equal(left(), [1, 4], 'faces and edges that are left');
        }
        const beside = await sheet(K, 2, 0, 4, 2, 1),
            { q, face, edges } = await withSquare(beside, 0, 0, 2, 2),
            lines = () =>
                q
                    .edgeIds()
                    .map((id) => q.edgePointAt(id, 0.5).join())
                    .sort();
        accepted(await K.erase(beside, { entityIds: [face, ...edges] }), 'erasing one of two with its edges');
        equal(lines(), ['2,2,1', '4,1,1'], 'the middles of the lines: one of the other is gone, and one is too long');
        K.undo(beside);
        // what the workaround does
        const shared = edges.filter((id) => q.edge(id).faceIds.length > 1);
        accepted(
            await K.erase(beside, { entityIds: edges.filter((id) => !shared.includes(id)) }),
            'erasing three edges',
        );
        accepted(await K.erase(beside, { entityIds: shared }), 'erasing the one between them');
        equal(lines(), ['3,0,1', '3,2,1', '4,1,1'], 'the middles of the lines that are left');
    }),

    probe(
        13,
        'unite leaves a solid apart that fills the corner between two which touch along a line',
        async ({ K }) => {
            // four rooms, two by two, of heights 2, 4, 1 and 3, in an order that first joins the two at the back
            const heights = [
                [5, 5, 3],
                [0, 5, 1],
                [0, 0, 2],
                [5, 0, 4],
            ];
            const rooms = () => Promise.all(heights.map(([x, y, height]) => box(K, x, y, x + 5, y + 5, 0, height)));
            const [model, second, third, last] = await rooms(),
                q = K.query(model);
            accepted(await K.unite(model, { other: second }), 'the second room');
            accepted(await K.unite(model, { other: third }), 'the third room');
            equal(q.bodies().length, 1, 'the bodies of three rooms');
            const joined = model.clone();
            const { notices } = accepted(await K.unite(model, { other: last }), 'the last room');
            near(volume(K, model), 250, 'the volume');
            equal([q.bodies().length, notices.length], [2, 0], 'the bodies of four rooms, and the notices');
            // the workaround: a pin around the line joins them first, and what stands out of it goes again
            const pin = await box(K, 4.9, 4.9, 5.1, 5.1, 0, 4),
                outside = pin.clone(),
                [, , , box4] = await rooms();
            accepted(await K.subtract(outside, { other: joined }), 'the pin without the rooms');
            accepted(await K.subtract(outside, { other: box4 }), 'the pin without the last room');
            accepted(await K.unite(joined, { other: pin }), 'the pin');
            accepted(await K.unite(joined, { other: box4 }), 'the last room beside the pin');
            accepted(await K.subtract(joined, { other: outside }), 'what stands out');
            near(volume(K, joined), 250, 'the volume with the pin');
            equal([summary(K, joined).closed, summary(K, joined).problems], [[true], 0], 'the bodies with the pin');
        },
    ),

    probe(14, 'unite keeps a curved line between two faces at one height, and no straight one', async ({ K }) => {
        const filled = async (plug) => {
            const model = await box(K, -4, -4, 4, 4, 0, 3);
            accepted(await K.subtract(model, { other: plug }), 'a hole');
            accepted(await K.unite(model, { other: plug }), 'the same shape in the hole again');
            near(volume(K, model), 192, 'the volume');
            return model;
        };
        isBox(K, await filled(await box(K, -1, -1, 1, 1, 0, 3)), 'the box with a square hole that was filled');
        const model = await filled(await cylinder(K)),
            q = K.query(model),
            curves = () => q.edgeIds().filter((id) => q.edge(id).curve !== 'line');
        equal([q.counts().faceCount, curves().length], [8, 2], 'faces and curved lines with a round one');
        // the workaround: each line is erased
        accepted(await K.erase(model, { entityIds: curves() }), 'erasing the curved lines');
        isBox(K, model, 'the box');
    }),

    probe(15, 'a cut down to a flat face leaves lines on it, and takes a loose line there away', async ({ K }) => {
        // a wall 6 long, 1 thick and 5 high in the middle of a floor, and a door of 3 by 4 through it
        const model = await sheet(K, 0, 0, 10, 10),
            q = K.query(model);
        const outline = async (...points) => accepted(await K.draw.line(model, { points, closed: true }), 'an outline');
        const pushAt = async (origin, direction, mode, distance) => {
            const { faceId } = q.pickFace(origin, direction),
                along = q.face(faceId).normal.reduce((sum, n, i) => sum + n * direction[i], 0);
            accepted(await K.offset(model, { mode, faceIds: [faceId], distance: distance * Math.sign(along) }), mode);
        };
        const onFloor = (ids) => ids.every((id) => Math.abs(q.position(id)[2]) < 1e-9);
        const floor = () => {
            const faces = q.faceIds().map((id) => q.face(id));
            return faces.filter((f) => onFloor(f.outline) && f.normal[2] > 0).map((f) => f.area);
        };
        await outline([2, 4, 0], [8, 4, 0], [8, 5, 0], [2, 5, 0]);
        await pushAt([5, 4.5, 9], [0, 0, -1], 'wall', -5);
        near(floor(), [94], 'the floor around the wall');
        const points = [
            [4, 5.1, 0],
            [4, 8, 0],
        ];
        accepted(await K.draw.line(model, { points }), 'a loose line behind the wall');
        await outline([3, 4, 0], [6, 4, 0], [6, 4, 4], [3, 4, 4]);
        const before = new Set(q.edgeIds());
        await pushAt([4, -9, 2], [0, 1, 0], 'push', 1);
        // as wide as the door, and 5 % of its diagonal deep
        near(floor().sort(), [0.75, 93.25], 'the floor after the cut', 1e-5);
        equal(wires(q), [], 'what is left of the loose line');
        // the workaround: the lines go again
        const marks = q.edgeIds().filter((id) => {
            const { start, end, faceIds } = q.edge(id);
            return !before.has(id) && faceIds.length === 2 && onFloor([start, end]) && q.edgePointAt(id, 0.5)[1] > 5;
        });
        equal(marks.length, 4, 'the three lines of the cut, one of them in two where the loose line was');
        accepted(await K.erase(model, { entityIds: marks }), 'erasing them');
        near(floor(), [94], 'the floor');

        // the same cutter reaches into a step of 2 by 5 and 1 high at the back of a wall, where a door of 4 by 7 is wider than it
        const wall = await box(K, 0, 0, 20, 1, 0, 9);
        accepted(await K.unite(wall, { other: await box(K, 10, 1, 12, 6, 0, 1) }), 'the step');
        const corners = /** @type {any} */ ([
            [9, 0, 0],
            [13, 0, 0],
            [13, 0, 7],
            [9, 0, 7],
        ]);
        accepted(await K.draw.rectangle(wall, { corners }), 'the door');
        const { faceId } = K.query(wall).pickFace([11, -9, 3], [0, 1, 0]),
            { model: door } = accepted(K.extract(wall, { entityIds: [faceId] }), 'the door alone'),
            cut = wall.clone();
        accepted(await K.offset(wall, { mode: 'push', faceIds: [faceId], distance: -1 }), 'the push');
        near(
            volume(K, wall),
            190 - 28 - 2 * 0.05 * Math.hypot(4, 7),
            'the volume, with a piece of the step gone',
            1e-5,
        );
        // the workaround: the door is cut out as a solid of its own
        accepted(await K.offset(door, { mode: 'push', faceIds: K.query(door).faceIds(), distance: -1 }), 'its solid');
        accepted(await K.subtract(cut, { other: door }), 'the cut');
        near(volume(K, cut), 162, 'the volume without the door');
    }),

    probe(16, 'unite leaves a solid apart when a line goes through it from the face it stands on', async ({ K }) => {
        // a post of 5 stands on the top of a slab, and a line goes up in its middle, as the path of Follow Me does
        const united = async (/** @type {number} */ height) => {
            const model = await box(K, 0, 0, 4, 4, 0, 1),
                points = /** @type {any} */ ([
                    [2, 2, 1],
                    [2, 2, 1 + height],
                ]);
            if (height) accepted(await K.draw.line(model, { points }), 'the line');
            const { notices } = accepted(await K.unite(model, { other: await box(K, 1, 1, 3, 3, 1, 5) }), 'the post');
            near(volume(K, model), 36, 'the volume');
            const solids = K.query(model)
                .bodies()
                .filter((b) => b.faceIds.length);
            return [solids.length, notices.length];
        };
        equal(await united(5), [2, 0], 'the solids with a line to the top, and the notices');
        equal(await united(3), [1, 0], 'with a line that ends inside');
        // the workaround: the line is away while the two are united
        equal(await united(0), [1, 0], 'without a line');
    }),
    probe(17, 'a face that is put in or moved onto a face in its plane lies there twice', async ({ K }) => {
        const wall = () => box(K, 0, 0, 20, 1, 0, 9),
            window = (/** @type {number} */ y) => ({
                corners: [
                    [3, y, 3],
                    [6, y, 3],
                    [6, y, 7],
                    [3, y, 7],
                ],
            });
        const counts = (model) => [K.query(model).counts().faceCount, K.query(model).bodies().length];
        const put = await wall(),
            other = newModel(K);
        accepted(await K.draw.rectangle(other, window(0)), 'the window of its own');
        equal(accepted(await K.insert(put, { other }), 'the insert').notices.length, 0, 'the notices of the insert');
        equal(counts(put), [7, 2], 'faces and bodies after the insert: the front is whole, with a sheet on it');

        const moved = await wall(),
            { created } = accepted(await K.draw.rectangle(moved, window(-2)), 'the window in front'),
            there = { entityIds: created.faces, matrix: shift(0, 2, 0) };
        accepted(await K.transformEntities(moved, there), 'the move');
        equal(counts(moved), [8, 2], 'after the move: the front is divided, with a sheet on that part');

        // the workaround: it is drawn there
        const drawn = await wall();
        accepted(await K.draw.rectangle(drawn, window(0)), 'the window on the wall');
        equal(counts(drawn), [7, 1], 'after drawing: the front is divided, and nothing lies on it');
    }),

    probe(18, 'erase fills the opening of another shape in the plane', async ({ K }) => {
        const model = await sheet(K, 0, 0, 6, 6),
            q = K.query(model),
            square = async (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size) => {
                const corners = [
                    [x, y, 0],
                    [x + size, y, 0],
                    [x + size, y + size, 0],
                    [x, y + size, 0],
                ];
                return accepted(await K.draw.rectangle(model, { corners }), 'a square').created.faces[0];
            };
        accepted(await K.erase(model, { entityIds: [await square(1, 1, 4)] }), 'erasing the face in the frame');
        const beside = await square(8, 0, 1),
            named = [beside, ...q.face(beside).edgeIds],
            r = accepted(await K.erase(model, { entityIds: named }), 'erasing the square beside the frame');
        equal(q.counts().faceCount, 2, 'the frame, and a face in its opening');
        const made = r.became.faces.filter(({ kind, from }) => kind === 'made' && !from.length).map(({ face }) => face);
        equal(made, r.created.faces, 'the faces that were made from no other');
        // what the workaround does then
        accepted(await K.erase(model, { entityIds: made }), 'erasing that face');
        equal(q.counts().faceCount, 1, 'the frame');
    }),

    probe(19, 'unite refuses a solid on a flat face beside the model, or leaves that face below it', async ({ K }) => {
        // a box goes through a wall of a room, and its bottom is level with the floor
        const walls = await room(K, 10, 10, 3),
            q = K.query(walls),
            other = await box(K, -2, 4, 3, 6, 0, 2);
        await quietly(async () =>
            refused(await K.unite(walls.clone(), { other }), 'postcondition-refused', 'the box in the wall'),
        );

        // beside a house on one ground it says ok, and the ground goes on below the box
        const house = await box(K, 0, 0, 10, 10, 0, 8),
            ground = await sheet(K, -5, -5, 25, 15);
        accepted(await K.draw.rectangle(ground, { corners: rect(0, 0, 10, 10) }), 'the place of the house');
        const place = K.query(ground)
            .faceIds()
            .filter((id) => Math.abs(K.query(ground).face(id).area - 100) < 1e-6);
        accepted(await K.erase(ground, { entityIds: place }), 'its hole');
        accepted(await K.insert(house, { other: ground }), 'the ground around it');
        const { notices } = accepted(await K.unite(house, { other: await box(K, 10, 2, 18, 8, 0, 7) }), 'the garage');
        equal(notices.length, 0, 'the notices');
        near(areas(K.query(house)), [48, 452], 'the ground, with a piece below the garage');

        // the workaround: the place of the box is cut out of the walls and the floor first, and then filled
        accepted(await K.subtract(walls, { other }), 'the cut');
        near(areas(q), [4, 60], 'the floor after the cut');
        const below = floors(q).filter((id) => q.face(id).area < 5);
        accepted(await K.erase(walls, { entityIds: below }), 'erasing the piece below the box');
        accepted(await K.unite(walls, { other }), 'the box in its place');
        near([volume(K, walls), ...areas(q)], [124, 60], 'the volume and the floor');
    }),

    probe(
        20,
        'unite joins no flat face to the new solid, and lifting one joins it except around a hole',
        async ({ K }) => {
            const walls = await room(K, 10, 10, 3),
                q = K.query(walls),
                other = await box(K, -2, 4, 3, 6, 0, 2);
            accepted(await K.subtract(walls, { other }), 'the cut');
            const below = floors(q).filter((id) => q.face(id).area < 5);
            accepted(await K.erase(walls, { entityIds: below }), 'erasing the piece below the box');
            accepted(await K.unite(walls, { other }), 'the box in its place');
            /** The areas of the floor after a line is drawn from the box to the wall, in a copy of the model. */
            const across = async () => {
                const model = walls.clone(),
                    points = /** @type {any} */ ([
                        [3, 5, 0],
                        [9, 5, 0],
                    ]);
                accepted(await K.draw.line(model, { points }), 'a line across the floor');
                return areas(K.query(model));
            };
            const floor = floors(q);
            equal(doubled(q), 3, 'the lines around the foot of the box that lie twice');
            near(await across(), [60], 'the floor with a line across it: nothing is divided');
            await lifted(K, walls);
            equal([doubled(q), floors(q)], [0, floor], 'the lines that lie twice after that, and the floor itself');
            near(await across(), [30, 30], 'the floor with a line across it');

            // around a hole nothing is joined, unless lines divide the face there. A shift makes one face of the two parts.
            const ground = async (/** @type {any[]} */ lines, /** @type {any} */ ways = undefined) => {
                const model = await box(K, 4, 4, 6, 6, 0, 2),
                    flat = await sheet(K, 0, 0, 10, 10),
                    own = K.query(flat);
                accepted(await K.draw.rectangle(flat, { corners: rect(4, 4, 6, 6) }), 'the place of the box');
                const place = own.faceIds().filter((id) => own.face(id).area < 5);
                accepted(await K.erase(flat, { entityIds: place }), 'its hole');
                for (const points of lines) accepted(await K.draw.line(flat, { points }), 'a line from the hole');
                accepted(await K.insert(model, { other: flat }), 'the ground around the box');
                await lifted(K, model, ways);
                return [doubled(K.query(model)), floors(K.query(model)).length];
            };
            const corner = (/** @type {number} */ from, /** @type {number} */ to) => [
                    [from, from, 0],
                    [to, to, 0],
                ],
                lines = [corner(4, 0), corner(6, 10)];
            equal(await ground([]), [4, 1], 'the lines around the box that lie twice, and the parts of the ground');
            equal(await ground(lines), [0, 2], 'the same with two lines from the hole');
            equal(await ground(lines, [shift(0, 0, 1), shift(0, 0, -1)]), [0, 1], 'the same with a shift');
        },
    ),

    probe(21, 'subtract puts a corner of a divided floor in the wrong place', async ({ K }) => {
        // a room of 12 by 10 whose floor is divided at y = 5.5, and a box on it at the right wall, across that line
        const cut = async (/** @type {number} */ z) => {
            const model = await room(K, 12, 10, 4),
                q = K.query(model),
                points = /** @type {any} */ ([
                    [1, 5.5, 0],
                    [11, 5.5, 0],
                ]);
            accepted(await K.draw.line(model, { points }), 'the line across the floor');
            accepted(await K.subtract(model, { other: await box(K, 4.5, 2.5, 11, 7, z, 1 - z) }), 'the cut');
            const corners = floors(q).flatMap((id) => q.face(id).outline.map((v) => q.position(v)));
            return Math.max(...corners.filter(([x, y]) => x > 10.9 && y < 8.9).map(([, y]) => y));
        };
        near(await cut(0), 7.923076923, 'the corner at the wall, which belongs at 7', 1e-6);
        // the workaround: a box that reaches a little through the floor
        near(await cut(-0.001), 7, 'with a box that reaches a little through the floor');
    }),

    probe(22, 'unite and subtract remove every loose line of a model without an open face', async ({ K }) => {
        const left = async (/** @type {'unite' | 'subtract'} */ verb, /** @type {boolean} */ hasSheet) => {
            const model = await box(K, 0, 0, 20, 1, 0, 9),
                q = K.query(model),
                line = async (/** @type {any} */ points) => accepted(await K.draw.line(model, { points }), 'a line');
            await line([
                [0, -20, 0],
                [1, -20, 1],
            ]);
            // this one hangs on the top of the wall
            await line([
                [15, 0, 9],
                [15, -3, 9],
            ]);
            if (hasSheet) accepted(await K.insert(model, { other: await sheet(K, 50, 50, 51, 51) }), 'a face far away');
            accepted(await K[verb](model, { other: await box(K, 9, -0.5, 12, 0.5, 3, 4) }), verb);
            return q.edgeIds().filter((id) => q.edge(id).wire).length;
        };
        equal([await left('unite', false), await left('subtract', false)], [0, 0], 'the lines that are left');
        // the workaround: a small face is there meanwhile
        equal([await left('unite', true), await left('subtract', true)], [2, 2], 'with an open face far away');
    }),
];
