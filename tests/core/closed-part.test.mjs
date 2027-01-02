// A solid with flat pieces or lines on it counts as a solid: for its volume, and for Explode, Union, Subtract and Intersect
// (ADR-0050). Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, FT, faceToward, ft, ft3, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const shape = (core, id = 'root') => {
    const { solids, volume, problems } = core.read().definitions.find((d) => d.id === id);
    return [solids, Number(ft3(volume ?? 0).toFixed(2)), problems];
};
const line = (core, ...points) => ok(core.run('line', { points: points.map((p) => ft(...p)) }));
/** A box of 5' by 10' by 8', 400 cubic feet, with the other half of its floor attached at the bottom. */
async function halfWithFloor() {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 10, 10) }));
    await line(core, [5, 0, 0], [5, 10, 0]);
    const half = core.faces().find((f) => f.outline.every(([x]) => x < 5.1 * FT));
    await ok(core.run('push', { face: half.id, distance: 8 * FT * Math.sign(half.normal[2]) }));
    return core;
}
const grouped = async (core) => (await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }))).instance;
const definitionOf = (core, instance) => core.read().instances.find((i) => i.id === instance).definition;
/** A box as a group beside what is in the model, which stays. */
async function boxBeside(core, x0, y0, x1, y1, height) {
    const there = new Set(core.faces().map((f) => f.id));
    await box(core, x0 + 100, y0, x1 + 100, y1, height);
    const faces = core.faces().flatMap((f) => (there.has(f.id) ? [] : [f.id])),
        { instance } = await ok(core.run('makeGroup', { faces }));
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(-100, 0, 0) }));
    return instance;
}

test('each closed part of a model counts as a solid, whatever hangs on it, and an open shape as none', async () => {
    const core = await halfWithFloor();
    assert.deepEqual(shape(core), [1, 400, 0]);
    assert.deepEqual(core.read().definitions[0].closed, [false], 'the kernel calls the whole body open');
    await line(core, [10, 5, 0], [14, 5, 0]);
    assert.deepEqual(shape(core), [1, 400, 0], 'with a line');
    await ok(core.run('rectangle', { corners: level(10, 0, 15, 10) }));
    const [last] = core.faces().filter((f) => f.outline.every(([x]) => x > 9.9 * FT));
    await ok(core.run('push', { face: last.id, distance: 2 * FT * Math.sign(last.normal[2]) }));
    assert.deepEqual(shape(core), [2, 500, 0], 'two boxes with a floor between them');
    await ok(core.run('erase', { entities: [faceToward(core, UP).id] }));
    assert.deepEqual(shape(core), [1, 100, 0], 'one of them without its top');
    const flat = await createCore();
    await ok(flat.run('rectangle', { corners: level(0, 0, 10, 10) }));
    assert.deepEqual(shape(flat), [0, 0, 0]);
});

test('a group of a solid with a flat piece explodes into a model, and into one that has such a piece', async () => {
    const core = await halfWithFloor(),
        instance = await grouped(core);
    await ok(core.run('explode', { instance }));
    assert.deepEqual(shape(core), [1, 400, 0]);
    assert.equal(core.faces().length, 7, 'the flat piece came along');
    const other = await boxBeside(core, 2, 2, 4, 4, 12);
    assert.deepEqual(shape(core), [1, 400, 0]);
    await ok(core.run('explode', { instance: other }));
    assert.deepEqual(shape(core), [1, 416, 0]);
    await ok(core.undo());
    assert.deepEqual(shape(core), [1, 400, 0]);
});
test('Union, Subtract and Intersect take a group with a flat piece on its solid, first or second', async () => {
    for (const [kind, first, second] of /** @type {const} */ ([
        ['unite', 416, 416],
        ['subtract', 368, 16],
        ['intersect', 32, 32],
    ]))
        for (const swapped of [false, true]) {
            const core = await halfWithFloor(),
                half = await grouped(core),
                other = await boxGroup(core, 2, 2, 4, 4, 12),
                [a, b] = swapped ? [other, half] : [half, other];
            await ok(core.run('boolean', { kind, instance: a, other: b }));
            assert.deepEqual(
                shape(core, definitionOf(core, a)),
                [1, swapped ? second : first, 0],
                `${kind} ${swapped}`,
            );
        }
});

test('a line that hangs into an opening of a solid leaves it a solid', async () => {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 8);
    const front = (x0, z0, x1, z1) => [ft(x0, 0, z0), ft(x1, 0, z0), ft(x1, 0, z1), ft(x0, 0, z1)];
    const before = new Set(core.faces().map((f) => f.id));
    await ok(core.run('rectangle', { corners: front(3, 3, 7, 6) }));
    const [pane] = core.faces().filter((f) => !before.has(f.id) && f.outline.every(([, , z]) => z > 2.9 * FT));
    await ok(core.run('push', { face: pane.id, distance: 2 * FT * Math.sign(pane.normal[1]) }));
    assert.deepEqual(shape(core), [1, 776, 0]);
    // the next one reaches from below into the corner of the niche: its upper side hangs into the opening
    await ok(core.run('rectangle', { corners: front(6, 1, 7, 4) }));
    assert.deepEqual(shape(core), [1, 776, 0]);
});

/** Walls of half a foot, 9' high, around a floor of 19' by 13', as a group. 297 cubic feet, and 247 square feet of floor. */
async function roomGroup() {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }));
    await ok(core.run('inset', { face: core.faces()[0].id, distance: 0.5 * FT }));
    const ring = core.faces().find((f) => f.holes.length);
    await ok(core.run('push', { face: ring.id, distance: 9 * FT * Math.sign(ring.normal[2]) }));
    return { core, instance: await grouped(core) };
}
/** What a level outline covers, in square feet. */
const areaOf = (/** @type {number[][]} */ outline) =>
    Math.abs(outline.reduce((sum, [x, y], i) => sum + (x * outline.at(i - 1)[1] - y * outline.at(i - 1)[0]) / 2, 0))
    / FT ** 2;
/** The area in square feet of the level faces at the ground inside the walls. */
const floorOf = (core, id) => {
    const isInside = ([x, y, z]) =>
        Math.abs(z) < 1e-6 && x > 0.1 * FT && y > 0.1 * FT && x < 19.9 * FT && y < 13.9 * FT;
    const floors = core.faces(id).filter((f) => f.outline.every(isInside));
    const areas = floors.map((f) => f.holes.reduce((left, hole) => left - areaOf(hole), areaOf(f.outline)));
    return Number(areas.reduce((sum, area) => sum + area, 0).toFixed(2));
};

test('a room with its floor explodes into the model and into a shape beside it, and the floor stays', async () => {
    const { core, instance } = await roomGroup();
    await ok(core.run('explode', { instance }));
    assert.deepEqual([shape(core), floorOf(core, 'root')], [[1, 297, 0], 247], 'into nothing');
    const beside = await roomGroup();
    await box(beside.core, 20, 0, 24, 4, 4);
    await ok(beside.core.run('explode', { instance: beside.instance }));
    assert.deepEqual(
        [shape(beside.core), floorOf(beside.core, 'root')],
        [[1, 297 + 64, 0], 247],
        'onto a box at its wall',
    );
});

for (const [
    what,
    kind,
    corners,
    solids,
    volume,
    floor,
] of /** @type {[string, string, number[], number, number, number][]} */ ([
    ['Subtract of a box across a wall', 'subtract', [4, -1, 8, 0.5, 6], 1, 297 - 12, 247],
    ['Subtract of a box that stands on the floor', 'subtract', [8, 4, 10, 6, 4], 1, 297, 247],
    ['Union with a box that stands free on the floor', 'unite', [8, 4, 10, 6, 4], 2, 297 + 16, 247], // its bottom takes the place of a piece
    ['Union with a box at the outside of a wall', 'unite', [4, -4, 8, 0, 4], 1, 297 + 64, 247],
    ['Intersect with a box across a wall', 'intersect', [4, -1, 8, 0.5, 6], 1, 12, 0],
]))
    test(`${what} gives the right volume for a room, and leaves its floor`, async () => {
        const { core, instance } = await roomGroup(),
            other = await boxBeside(core, ...corners),
            id = definitionOf(core, instance);
        await ok(core.run('boolean', { kind, instance, other }));
        assert.deepEqual([shape(core, id), floorOf(core, id)], [[solids, volume, 0], floor]);
    });
