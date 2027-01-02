// What the kernel leaves of erased and pushed shapes (workarounds 11 and 12): lines where three faces met, and points that nobody sees.
import assert from 'node:assert/strict';
import test from 'node:test';
import { toSegment } from '../random/find.mjs';
import { box, FT, ft, level, moveBy, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

const line = (core, points, closed = false) => ok(core.run('line', { points, closed }));
/** An upright rectangle on the ground, or at a height, in feet. */
const wall = (core, [x0, y0], [x1, y1], z0, z1) =>
    line(core, [ft(x0, y0, z0), ft(x1, y1, z0), ft(x1, y1, z1), ft(x0, y0, z1)], true);
const room = (core) => box(core, 0, 0, 10, 10, 8);

/** Shapes in which three faces meet at some lines. */
const SHAPES = {
    'a room with a wall across it': (core) => wall(core, [5, 0], [5, 10], 0, 8),
    'a room with a low wall across it': (core) => wall(core, [5, 0], [5, 10], 0, 4),
    'a room with two walls that cross, whose lines the kernel joins': async (core) => {
        await wall(core, [5, 0], [5, 10], 0, 8);
        await wall(core, [0, 5], [10, 5], 0, 8);
    },
    'a box with a parapet on two sides': async (core) => {
        await wall(core, [0, 0], [10, 0], 8, 12);
        await wall(core, [10, 0], [10, 10], 8, 12);
    },
};
const ids = (list) => list.map((x) => x.id);
const everythingIn = (core) => [...ids(core.faces()), ...ids(core.edges())];
/** How many faces, lines and corners a definition has. */
const counts = (core, id) => Object.values(core.read().definitions.find((d) => d.id === id).counts);

for (const [name, draw] of Object.entries(SHAPES)) {
    test(`a group made beside ${name} takes no line of it along`, async () => {
        const core = await createCore();
        await room(core);
        await draw(core);
        const shape = new Set(ids(core.faces()));
        await box(core, 20, 0, 23, 3, 3);
        const faces = ids(core.faces()).filter((id) => !shape.has(id)),
            { instance } = await ok(core.run('makeGroup', { faces })),
            { definition } = core.read().instances.find((i) => i.id === instance);
        assert.deepEqual(counts(core, definition), [6, 12, 8]);
        assert.deepEqual(core.read().definitions.find((d) => d.id === definition).closed, [true]);
    });

    test(`${name} leaves nothing behind when it is erased, or made into a group`, async () => {
        const core = await createCore();
        await room(core);
        await draw(core);
        const drawn = core.save(),
            whole = counts(core, 'root');
        await ok(core.run('erase', { entities: everythingIn(core) }));
        assert.deepEqual(counts(core, 'root'), [0, 0, 0]);
        await ok(core.undo());
        assert.equal(core.save(), drawn);

        const { instance } = await ok(core.run('makeGroup', { faces: ids(core.faces()) })),
            grouped = core.save();
        assert.deepEqual(counts(core, 'root'), [0, 0, 0]);
        assert.deepEqual(counts(core, core.read().instances.find((i) => i.id === instance).definition), whole);
        await ok(core.undo());
        assert.equal(core.save(), drawn);
        await ok(core.redo());
        assert.equal(core.save(), grouped);
    });
}

/** Where the lines of a definition lie, in whole feet. */
const places = (core, definition) =>
    core.edges(definition).map((e) =>
        [e.start, e.end]
            .map((p) => p.map((v) => Math.round(v / FT) || 0).join())
            .sort()
            .join(' to '),
    );

for (const name of ['a room with a wall across it', 'a room with two walls that cross, whose lines the kernel joins'])
    test(`lines that go on from the walls stay as they were drawn when ${name} goes, or when they go`, async () => {
        const core = await createCore();
        await room(core);
        await SHAPES[name](core);
        const entities = everythingIn(core),
            shape = places(core).sort();
        for (const [from, to] of [
            [-5, 0],
            [10, 14],
        ])
            await line(core, [ft(5, from, 0), ft(5, to, 0)]);
        const mine = ids(core.edges().filter((e) => e.wire));
        await ok(core.run('erase', { entities }));
        assert.deepEqual(places(core).sort(), ['5,-5,0 to 5,0,0', '5,10,0 to 5,14,0']);
        await ok(core.undo());

        const { instance } = await ok(core.run('makeGroup', { edges: mine }));
        assert.deepEqual(places(core, core.read().instances.find((i) => i.id === instance).definition).sort(), [
            '5,-5,0 to 5,0,0',
            '5,10,0 to 5,14,0',
        ]);
        assert.deepEqual(places(core).sort(), shape);
    });

test('a line that lies exactly on an edge of a shape stays when the shape goes', async () => {
    const core = await createCore();
    await room(core);
    const shape = everythingIn(core),
        known = new Set(shape);
    await line(core, [ft(0, 0, 20), ft(10, 0, 20)]);
    const entities = ids(core.edges().filter((e) => !known.has(e.id)));
    await ok(core.run('transform', { entities, matrix: moveBy(0, 0, -12) }));
    await ok(core.run('erase', { entities: shape }));
    assert.deepEqual(places(core), ['0,0,8 to 10,0,8']);
    await ok(core.undo());
    const { instance } = await ok(core.run('makeGroup', { faces: ids(core.faces()) }));
    assert.deepEqual(places(core), ['0,0,8 to 10,0,8']);
    assert.equal(core.edges(core.read().instances.find((i) => i.id === instance).definition).length, 12);
});

test('a group takes one of two lines that lie on each other, and leaves the other', async () => {
    const core = await createCore();
    await wall(core, [8, 4], [8, 10], 0, 4);
    await wall(core, [6, 4], [12, 4], 0, 4);
    await box(core, 6, 0, 10, 4, 4);
    const edges = new Map(core.edges().map((e) => [e.id, e])),
        twice = places(core).filter((place, i, all) => all.indexOf(place) !== i);
    assert.deepEqual(twice.sort(), ['6,4,0 to 6,4,4', '6,4,0 to 8,4,0', '6,4,4 to 8,4,4', '8,4,0 to 8,4,4']);
    // what stands behind the box and right of x = 8 ft becomes a group, and each line of another face stays
    const isInGroup = (f) => f.outline.every((p) => p[0] > 7.9 * FT && p[1] > 3.9 * FT),
        rest = core.faces().filter((f) => !isInGroup(f)),
        stays = [...new Set(rest.flatMap((f) => f.edges))].map((id) => edges.get(id));
    await ok(core.run('makeGroup', { faces: ids(core.faces().filter(isInGroup)) }));
    const isOn = (p, e) => toSegment(p, e.start, e.end) < 1e-6;
    for (const e of stays)
        for (const t of [0.1, 0.5, 0.9]) {
            const p = e.start.map((v, i) => v + (e.end[i] - v) * t);
            assert.ok(core.edges().some((is) => isOn(p, is)));
        }
});

test('a group made while three faces meet elsewhere has no corner too many', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 20, 20) }));
    await ok(core.run('rectangle', { corners: level(6, 6, 14, 14) }));
    await line(core, [ft(10, 6, 0), ft(10, 14, 0)]);
    await box(core, 30, 0, 40, 10, 8);
    await wall(core, [35, 0], [35, 10], 0, 8);
    const ring = core.faces().find((f) => f.outline.some((p) => p[0] < 0.1) && f.outline.length === 4),
        { instance } = await ok(core.run('makeGroup', { faces: [ring.id] })),
        { definition } = core.read().instances.find((i) => i.id === instance),
        [{ id, normal, holes }] = core.faces(definition);
    assert.deepEqual(
        holes.map((hole) => hole.length),
        [4],
    );
    await ok(core.run('push', { face: id, distance: 3 * FT * Math.sign(normal[2]), inside: instance }));
    assert.deepEqual(counts(core, definition), [10, 24, 16]);
});

test('a push that takes in the corner of an open box leaves no point that nobody sees', async () => {
    const core = await createCore();
    await box(core, 28, 12, 35, 18, 2);
    const front = core.edges().find((e) => [e.start, e.end].every((p) => p[1] < 12.1 * FT && p[2] > 1.9 * FT));
    await ok(core.run('erase', { entities: [front.id] }));
    const before = new Set(ids(core.faces()));
    await line(core, [ft(26, 14, 0), ft(32.5, 14, 0), ft(32.5, 17.25, 0), ft(29.25, 20.5, 0), ft(26, 20.5, 0)], true);
    const beside = core.faces().find((f) => !before.has(f.id) && f.outline.some((p) => p[0] < 27 * FT)),
        drawn = core.save();
    await ok(core.run('push', { face: beside.id, distance: 5 * FT * Math.sign(beside.normal[2]) }));
    const [{ loosePoints, problems }] = core.read().definitions;
    assert.deepEqual([loosePoints, problems], [0, 0]);
    await ok(core.undo());
    assert.equal(core.save(), drawn);
});

test('a line beside a face without an area can be deleted', async () => {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 8);
    const circle = async (z, face) =>
        (await ok(core.run('circle', { center: ft(4, 0, z), radius: 1.5 * FT, normal: [0, -1, 0], face }))).faces[0];
    const front = core.faces().find((f) => f.normal[1] < -0.9);
    // two circles that touch, and a push of one: a narrow face is left where they meet
    const touching = await circle(6, await circle(3, front.id));
    await ok(core.run('push', { face: touching, distance: 0.5 * FT }));
    const narrow = core.faces().find((f) => !f.normal && f.outline.length === 4);
    for (const id of narrow.edges) {
        await ok(core.run('erase', { entities: [id] }));
        await ok(core.undo());
    }
});
