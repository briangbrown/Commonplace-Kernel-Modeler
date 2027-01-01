// A push of a face with others in its plane: they move into a group of their own, and the push gives a closed solid
// (D003-4, ADR-0020). Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FT, ft, ft3, level, model, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const whole = (core, id = 'root') => {
    const { closed, volume, problems, counts } = core.read().definitions.find((d) => d.id === id);
    return {
        closed,
        volume: volume === null ? null : Number(ft3(volume).toFixed(2)),
        problems,
        faces: counts.faceCount,
    };
};
const solid = (core, volume, id = 'root') => {
    const { faces: _, ...rest } = whole(core, id);
    assert.deepEqual(rest, { closed: [true], volume, problems: 0 });
};
const groups = (core) =>
    core.read().instances.map((i) => [i.name, core.faces(i.definition).length, whole(core, i.definition).problems]);
const withHole = (core, id) => core.faces(id).find((f) => f.holes.length);
const withoutHole = (core, id) => core.faces(id).find((f) => !f.holes.length);
const pushed = async (core, face, feet, options) => {
    const r = await core.run('push', { face: face.id, distance: feet * FT, ...options });
    assert.equal(r.ok, true, r.message);
    return r.message;
};

/** A level rectangle with lines drawn across it. */
async function divided(width, depth, ...lines) {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, width, depth) }));
    for (const [a, b] of lines) await ok(core.run('line', { points: [ft(...a, 0), ft(...b, 0)] }));
    return core;
}
/** A ring of 20' by 14', half a foot wide, around a floor with lines drawn across it. */
async function ring(...lines) {
    const core = await divided(20, 14);
    await ok(core.run('inset', { face: core.faces()[0].id, distance: 0.5 * FT }));
    for (const [a, b] of lines) await ok(core.run('line', { points: [ft(...a, 0), ft(...b, 0)] }));
    return core;
}
async function squareInSquare() {
    const core = await divided(10, 10);
    await ok(core.run('rectangle', { corners: level(3, 3, 7, 7) }));
    return core;
}
const ACROSS = [
        [10, 0.5],
        [10, 13.5],
    ],
    ALONG = [
        [0.5, 7],
        [19.5, 7],
    ],
    HALF = [
        [5, 0],
        [5, 10],
    ];

// The six measured cases: docs/reviews/2026-12/measurements.md, "D003", table 2.
const FLOOR = 'The face inside the ring was moved into its own group, “Floor”, so the walls close into a solid.',
    FLOORS = (n) =>
        `The ${n} faces inside the ring were moved into one group, “Floor”, so the walls close into a solid.`,
    BESIDE = 'The face beside the one you pushed was moved into its own group, “Faces”, so the push made a solid.';
for (const [what, make, pick, height, volume, message, group] of /** @type {const} */ ([
    ['a ring around a whole floor', () => ring(), withHole, 9, 297, FLOOR, ['Floor', 1, 0]],
    ['a ring around a floor in two: BUG-9', () => ring(ACROSS), withHole, 9, 297, FLOORS(2), ['Floor', 2, 0]],
    ['a ring around a floor in four', () => ring(ACROSS, ALONG), withHole, 9, 297, FLOORS(4), ['Floor', 4, 0]],
    ['one half of a square: BUG-9', () => divided(10, 10, HALF), withoutHole, 3, 150, BESIDE, ['Faces', 1, 0]],
    ['a square inside a square', squareInSquare, withoutHole, 3, 48, BESIDE, ['Faces', 1, 0]],
    ['the face around that square', squareInSquare, withHole, 3, 252, FLOOR, ['Floor', 1, 0]],
])) {
    test(`a push of ${what} gives a closed solid of ${volume} ft³, either way, in one undo step`, async () => {
        for (const way of [1, -1]) {
            const core = await make(),
                before = model(core),
                steps = core.history().undo.length,
                face = pick(core);
            assert.equal(await pushed(core, face, way * height), message);
            solid(core, volume);
            const end = core
                .faces()
                .find((f) => f.id === face.id)
                .outline.map((p) => Math.round(p[2] / FT));
            assert.deepEqual([...new Set(end)], [way * height * Math.sign(face.normal[2])], 'the way the face looked');
            assert.deepEqual(groups(core), [group]);
            const after = model(core);
            assert.equal(core.history().undo.length, steps + 1);
            await ok(core.undo());
            assert.deepEqual(model(core), before);
            await ok(core.redo());
            assert.deepEqual(model(core), after);
        }
    });
}

test('a window can be cut into walls whose floor was divided, and leaves 289.00 ft³: BUG-9', async () => {
    const core = await ring(ACROSS);
    await pushed(core, withHole(core), 9);
    const corners = [ft(8, 0, 3), ft(12, 0, 3), ft(12, 0, 7), ft(8, 0, 7)];
    const [face] = (await ok(core.run('rectangle', { corners }))).faces;
    assert.equal(await pushed(core, { id: face }, -0.5), '');
    solid(core, 289);
});

test('the faces that move out keep their paint, and so does the pushed face', async () => {
    const core = await divided(
        30,
        10,
        [
            [10, 0],
            [10, 10],
        ],
        [
            [20, 0],
            [20, 10],
        ],
    );
    const at = (f) => Math.round(Math.min(...f.outline.map((p) => p[0])) / FT),
        paint = { 0: '#a8482e', 10: '#7a8f5a', 20: '#c9a27a' };
    for (const f of core.faces()) await ok(core.run('paint', { faces: [f.id], color: paint[at(f)] }));
    const [middle] = core.faces().filter((f) => at(f) === 10);
    await pushed(core, middle, 3);
    assert.equal(core.faces().find((f) => f.id === middle.id).color, paint[10]);
    const [{ definition }] = core.read().instances;
    assert.deepEqual(Object.fromEntries(core.faces(definition).map((f) => [at(f), f.color])), {
        0: paint[0],
        20: paint[20],
    });
});

test('a corrected height moves the faces out once, and a refused one leaves what was there', async () => {
    const core = await divided(10, 10, HALF),
        face = withoutHole(core);
    await pushed(core, face, 3);
    await pushed(core, face, 5, { correct: true });
    solid(core, 250);
    assert.deepEqual(groups(core), [['Faces', 1, 0]]);
    const before = model(core);
    const refused = await core.run('push', { face: face.id, distance: 1e-6, correct: true });
    assert.deepEqual([refused.ok, refused.message], [false, 'Offset needs a distance other than zero.']);
    assert.deepEqual(model(core), before);
});

test('inside a group the faces move out of every copy of it, and no copy loses them', async () => {
    const core = await divided(10, 10, HALF);
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) })),
        { definition } = core.read().instances[0];
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(20, 0, 0), copy: true }));
    const before = model(core);
    assert.equal(await pushed(core, withoutHole(core, definition), 3, { inside: instance }), BESIDE);
    solid(core, 150, definition);
    const places = (name) => core.read().instances.flatMap((i) => (i.name === name ? [i.matrix[12] / FT] : []));
    assert.deepEqual(
        [places('Group'), places('Faces')].map((xs) => xs.map(Math.round)),
        [
            [0, 20],
            [0, 20],
        ],
    );
    assert.deepEqual(whole(core, 'root').faces, 0);
    await ok(core.undo());
    assert.deepEqual(model(core), before);
});

test('round faces, and faces that touch only at a corner, move out too', async () => {
    const circle = { center: ft(5, 5, 0), radius: 2 * FT, normal: UP };
    for (const [pick, volume] of /** @type {const} */ ([
        [withoutHole, 12 * Math.PI],
        [withHole, 300 - 12 * Math.PI],
    ])) {
        const core = await divided(10, 10);
        await ok(core.run('circle', circle));
        await pushed(core, pick(core), 3);
        solid(core, Number(volume.toFixed(2)));
    }
    const core = await divided(10, 10);
    await ok(core.run('rectangle', { corners: level(10, 10, 14, 14) }));
    await pushed(core, core.faces()[0], 3);
    solid(core, 300);
});

test('each room of a divided plan closes, whatever was pushed before it', async () => {
    const core = await divided(
        20,
        20,
        [
            [10, 0],
            [10, 20],
        ],
        [
            [0, 10],
            [20, 10],
        ],
    );
    const room = (x, y, definition) =>
        core
            .faces(definition)
            .find((f) =>
                f.outline.every(
                    ([a, b]) => a > (x - 0.1) * FT && a < (x + 10.1) * FT && b > (y - 0.1) * FT && b < (y + 10.1) * FT,
                ),
            );
    await pushed(core, room(0, 0), 3);
    solid(core, 300);
    for (const [x, y, height, left] of [
        [10, 0, 4, 2],
        [0, 10, 5, 1],
        [10, 10, 6, 0],
    ]) {
        const { id, definition } = core.read().instances.at(-1);
        await pushed(core, room(x, y, definition), height, { inside: id });
        solid(core, 100 * height, definition);
        if (left) assert.deepEqual(groups(core).at(-1).slice(1), [left, 0]);
    }
    assert.equal(core.read().instances.length, 3);
});

test('a group made of both halves of a floor leaves no face behind in the ring', async () => {
    const core = await ring(ACROSS);
    const halves = core.faces().flatMap((f) => (f.holes.length ? [] : [f.id]));
    const { instance } = await ok(core.run('makeGroup', { faces: halves }));
    assert.deepEqual(
        core.faces().map((f) => f.holes.length),
        [1],
    );
    assert.equal(core.faces(core.read().instances.find((i) => i.id === instance).definition).length, 2);
});

// The ring is wanted alone: what fills its hole must not come along as one more face.
test('a ring around a floor in two is grouped or copied as one face with one hole', async () => {
    for (const copy of [false, true]) {
        const core = await ring(ACROSS),
            { id } = withHole(core);
        if (copy) await ok(core.run('transform', { entities: [id], matrix: moveBy(30, 0, 0), copy }));
        else await ok(core.run('makeGroup', { faces: [id] }));
        const [{ definition }] = core.read().instances;
        assert.deepEqual(
            core.faces(definition).map((f) => f.holes.length),
            [1],
            copy ? 'the copy' : 'the group',
        );
    }
});

const line = (core, ...points) => ok(core.run('line', { points: points.map(([x, y, z = 0]) => ft(x, y, z)) }));
const wires = (core, id) => core.edges(id).filter((e) => e.wire).length;

test('a square that only a line joins to the pushed one moves out with the line, and no ring is spoken of', async () => {
    for (const side of [0, 1]) {
        const core = await divided(5, 5);
        await ok(core.run('rectangle', { corners: level(10, 0, 15, 5) }));
        await line(core, [5, 2], [10, 2]);
        assert.equal(await pushed(core, core.faces()[side], 3), BESIDE);
        solid(core, 75);
        assert.deepEqual(groups(core), [['Faces', 1, 0]]);
    }
});

test('a loose line on a part that moves out goes with it, and one on the pushed part alone stays', async () => {
    for (const [what, ...points] of /** @type {const} */ ([
        ['drawn from the divider into the other half', [5, 5], [8, 5]],
        ['standing on a corner of the divider', [5, 0], [5, 0, 4]],
        ['bent, and out of the other half', [10, 5], [14, 5], [14, 8]],
    ])) {
        const core = await divided(10, 10, HALF),
            half = core.faces().find((f) => f.outline.every(([x]) => x < 5.1 * FT));
        await line(core, ...points);
        const before = model(core);
        assert.equal(await pushed(core, half, 3), BESIDE, what);
        solid(core, 150);
        const [{ definition }] = core.read().instances;
        assert.deepEqual([wires(core), wires(core, definition)], [0, points.length - 1], what);
        await ok(core.undo());
        assert.deepEqual(model(core), before, what);
    }
    const core = await divided(10, 10, HALF),
        half = core.faces().find((f) => f.outline.every(([x]) => x < 5.1 * FT));
    await line(core, [0, 5], [3, 5]);
    assert.equal(
        await pushed(core, half, 3),
        'The face beside the one you pushed was moved into its own group, “Faces”. A loose line keeps this from being a closed solid. Erase the line.',
    );
    assert.equal(wires(core), 1);
});

// Circles drawn without the face that they lie on, as when the first point is not on a face of the model.
const circle = (core, x, y, radius) => ok(core.run('circle', { center: ft(x, y, 0), radius: radius * FT, normal: UP }));

test('a hole that fills again after the faces are gone is cleared again', async () => {
    const drawing = async () => {
        const core = await divided(12, 12);
        await ok(core.run('rectangle', { corners: level(6, 9, 8, 11) }));
        await circle(core, 8, 9, 3);
        await line(core, [7, 0], [8, 12]);
        return core;
    };
    const { length } = (await drawing()).faces();
    assert.equal(length, 5);
    for (let i = 0; i < length; i++) {
        const core = await drawing();
        assert.equal(
            await pushed(core, core.faces()[i], 3),
            'The 4 faces beside the one you pushed were moved into one group, “Faces”, so the push made a solid.',
        );
        assert.deepEqual(whole(core).closed, [true], `face ${i}`);
        assert.deepEqual(groups(core), [['Faces', 4, 0]]);
    }
});

test('a drawing whose faces and lines cannot be erased in one call is grouped and pushed all the same', async () => {
    const drawing = async () => {
        const core = await divided(12, 12);
        await circle(core, 9, 5, 3);
        await circle(core, 5, 5, 1);
        return core;
    };
    const core = await drawing(),
        faces = core.faces().map((f) => f.id);
    assert.equal(faces.length, 3);
    await ok(core.run('makeGroup', { faces }));
    assert.equal(core.faces(core.read().instances[0].definition).length, 3);
    for (const i of faces.keys()) {
        const again = await drawing();
        await pushed(again, again.faces()[i], 3);
        assert.deepEqual(whole(again).closed, [true], `face ${i}`);
    }
});
