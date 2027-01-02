// No tool makes a group by itself (ADR-0051): a floor stays inside its walls, an outline that touches a solid at a corner
// is drawn beside it, and Follow Me leaves its result in the edited model. Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as K from '@commonplace-technologies/kernel';
import { box, boxGroup, FT, faceToward, ft, ft3, level, model, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** How many solids a definition has, and their volume. It has no problem, and nothing made a group. */
const shape = (core, id = 'root', groups = 0) => {
    const { solids, volume, problems } = core.read().definitions.find((d) => d.id === id);
    assert.equal(problems, 0);
    assert.equal(core.read().instances.length, groups);
    return [solids, Number(ft3(volume ?? 0).toFixed(2))];
};
const rectangle = async (core, points, inside) =>
    (await ok(core.run('rectangle', { corners: points.map((p) => ft(...p)), inside }))).faces;
const line = async (core, points, inside) =>
    (await ok(core.run('line', { points: points.map((p) => ft(...p)), inside }))).edges;

/** Whether a point is within an outline, both seen from above. */
const isWithin = (outline, /** @type {number[]} */ [x, y]) => {
    let within = false;
    outline.forEach(([a, b], i) => {
        const [c, d] = outline.at(i - 1);
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) within = !within;
    });
    return within;
};
const isLevelAt = (f, z) => f.outline.every((p) => Math.abs(p[2] - z * FT) < 1e-6);
/** The level face over a point, at a height. */
const over = (core, x, y, z, id) =>
    core
        .faces(id)
        .find(
            (f) =>
                isLevelAt(f, z) && isWithin(f.outline, ft(x, y)) && !f.holes.some((hole) => isWithin(hole, ft(x, y))),
        );
/** Raise the level face over a point from one height to another. */
async function raise(core, /** @type {number[]} */ [x, y], from, to) {
    const { id: face, normal } = over(core, x, y, from),
        r = await core.run('push', { face, distance: (to - from) * FT * Math.sign(normal[2]) });
    assert.deepEqual([r.ok, r.message], [true, '']);
}
const WALL = [0.25, 7];
/** Walls of half a foot around a floor of 19' by 13', 20' by 14' in all, with lines drawn across the floor. */
async function walls(height, ...lines) {
    const core = await createCore();
    await rectangle(core, [
        [0, 0, 0],
        [20, 0, 0],
        [20, 14, 0],
        [0, 14, 0],
    ]);
    await rectangle(core, [
        [0.5, 0.5, 0],
        [19.5, 0.5, 0],
        [19.5, 13.5, 0],
        [0.5, 13.5, 0],
    ]);
    for (const points of lines) await line(core, points);
    if (height) await raise(core, WALL, 0, height);
    return core;
}
/** Cut an opening into the front wall. */
async function cut(core, x0, x1, z0, z1) {
    const [face] = await rectangle(core, [
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
    ]);
    await ok(core.run('push', { face, distance: -0.5 * FT }));
}
const ACROSS = [
    [10, 0.5, 0],
    [10, 13.5, 0],
];

// ── The floor inside walls ──

test('a whole floor goes up and down between walls with a window and a door', async () => {
    const core = await walls(9);
    assert.deepEqual(shape(core), [1, 297]);
    await cut(core, 4, 8, 3, 7);
    assert.deepEqual(shape(core), [1, 289]);
    await cut(core, 10, 13, 0, 7);
    assert.deepEqual(shape(core), [1, 278.5]);
    await raise(core, [5, 7], 0, 1);
    assert.deepEqual(shape(core), [1, 525.5]);
    await ok(core.undo());
    await raise(core, [5, 7], 0, -1);
    assert.deepEqual(shape(core), [1, 525.5], 'a pit of a foot');
});

test('the halves of a floor go up one after the other, behind two doors and a window', async () => {
    const core = await walls(9, ACROSS);
    await cut(core, 4, 7, 0, 7);
    await cut(core, 13, 16, 0, 7);
    await cut(core, 9, 9.9, 3, 5);
    assert.deepEqual(shape(core), [1, 275.1]);
    const before = model(core);
    await raise(core, [5, 7], 0, 0.5);
    assert.deepEqual(shape(core), [1, 336.85]);
    await raise(core, [15, 7], 0, 0.5);
    assert.deepEqual(shape(core), [1, 398.6]);
    await ok(core.undo());
    await ok(core.undo());
    assert.deepEqual(model(core), before, 'each is one step');
});

test('a floor that is raised to the top of the walls makes one plain box with them', async () => {
    const core = await walls(9);
    await raise(core, [5, 7], 0, 1);
    await raise(core, [5, 7], 1, 9);
    assert.deepEqual(shape(core), [1, 2520]);
    assert.deepEqual(core.read().definitions[0].counts, { faceCount: 6, edgeCount: 12, vertexCount: 8 });
});

test('walls go up around a floor that was raised before them, and down around one that was not', async () => {
    const core = await walls(0);
    await raise(core, [5, 7], 0, 1);
    await raise(core, WALL, 0, 9);
    assert.deepEqual(shape(core), [1, 544]);
    const down = await walls(0);
    await raise(down, WALL, 0, -3);
    assert.deepEqual(shape(down), [1, 99]);
});

test('each of two rooms, and a room inside a room, keeps its floor', async () => {
    const two = await createCore();
    for (const [x0, y0, x1, y1] of [
        [0, 0, 20, 14],
        [0.5, 0.5, 9.75, 13.5],
        [10.25, 0.5, 19.5, 13.5],
    ])
        await ok(two.run('rectangle', { corners: level(x0, y0, x1, y1) }));
    await raise(two, WALL, 0, 9);
    assert.deepEqual(shape(two), [1, 355.5]);
    await raise(two, [5, 7], 0, 1);
    assert.deepEqual(shape(two), [1, 475.75]);
    await raise(two, [15, 7], 0, 1);
    assert.deepEqual(shape(two), [1, 596]);

    const nested = await walls(0);
    for (const [from, to] of [
        [5, 9],
        [5.5, 8.5],
    ])
        await ok(nested.run('rectangle', { corners: level(from, from, to, to) }));
    await raise(nested, WALL, 0, 9);
    await raise(nested, [5.25, 7], 0, 9);
    assert.deepEqual(shape(nested), [2, 360]);
    await raise(nested, [7, 7], 0, 1);
    assert.deepEqual(shape(nested), [2, 369]);
});

test('a face that divides the inside of a box belongs to its solids, and is no floor', async () => {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 4);
    await rectangle(core, [
        [5, 0, 0],
        [5, 10, 0],
        [5, 10, 4],
        [5, 0, 4],
    ]);
    const inner = core.faces().find((f) => f.outline.every((p) => Math.abs(p[0] - 5 * FT) < 1e-6));
    assert.ok(inner, 'the face between the halves');
    assert.deepEqual(shape(core), [1, 400]);
    assert.deepEqual(core.read().definitions[0].closed, [true]);
    await ok(core.run('push', { face: faceToward(core, [1, 0, 0]).id, distance: 2 * FT }));
    assert.deepEqual(shape(core), [1, 480]);
});

/** A slab of 20' by 14' and 1' high on the walls, from a height on. */
async function roof(core, z) {
    const there = new Set(core.faces().map((f) => f.id));
    await box(core, 100, 0, 120, 14, 1);
    const faces = core.faces().flatMap((f) => (there.has(f.id) ? [] : [f.id])),
        { instance } = await ok(core.run('makeGroup', { faces }));
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(-100, 0, z) }));
    await ok(core.run('explode', { instance }));
}
/** A floor inside the walls at a height, pulled up by 1'. */
async function storey(core, z) {
    await rectangle(core, [
        [0.5, 0.5, z],
        [19.5, 0.5, z],
        [19.5, 13.5, z],
        [0.5, 13.5, z],
    ]);
    await raise(core, [5, 7], z, z + 1);
}
test('under a roof or an upper slab a door leaves the floor whole, and the floor goes up with the right volume', async () => {
    const volumes = [];
    for (const [height, build] of /** @type {[number, (core: any) => Promise<void>][]} */ ([
        [9, (core) => roof(core, 9)],
        [19, (core) => storey(core, 9)],
    ])) {
        const core = await walls(height);
        await build(core);
        volumes.push(shape(core));
        await cut(core, 8, 12, 0, 7);
        volumes.push(shape(core));
        // one floor, in front of the door, without a strip behind it
        assert.equal(core.faces().filter((f) => isLevelAt(f, 0) && f.normal[2] > 0).length, 1);
        await raise(core, [5, 7], 0, 1);
        volumes.push(shape(core));
    }
    assert.deepEqual(volumes, [
        [1, 577],
        [1, 563],
        [1, 810],
        [1, 874],
        [1, 860],
        [1, 1107],
    ]);
});

test('a room that a floor and a ceiling close is a hollow of one solid, in any order', async () => {
    for (const steps of [
        ['slab', 'floor'],
        ['floor', 'slab'],
    ]) {
        const core = await walls(9);
        for (const step of steps)
            if (step === 'slab') await storey(core, 4);
            else await raise(core, [5, 7], 0, 1);
        assert.deepEqual(shape(core), [1, 297 + 2 * 247], steps.join());
    }
    // a solid that stands free in the hollow is one of its own
    const core = await walls(9);
    await storey(core, 4);
    await raise(core, [5, 7], 0, 1);
    const there = new Set(core.faces().map((f) => f.id));
    await box(core, 100, 5, 102, 7, 1);
    const entities = core.faces().flatMap((f) => (there.has(f.id) ? [] : [f.id]));
    await ok(core.run('transform', { entities, matrix: moveBy(-90, 0, 2) }));
    assert.deepEqual(shape(core), [2, 297 + 2 * 247 + 4]);
});

test('a floor under a round wall and a roof is told from the solid too', async () => {
    const core = await createCore(),
        round = (r) => ok(core.run('circle', { center: ft(10, 10, 0), radius: r * FT, normal: UP }));
    await round(7);
    await round(6);
    const ring = core.faces().find((f) => f.holes.length);
    await ok(core.run('push', { face: ring.id, distance: 9 * FT * Math.sign(ring.normal[2]) }));
    await roof(core, 9);
    const before = shape(core)[1],
        [floor] = core.faces().filter((f) => isLevelAt(f, 0) && !f.holes.length);
    await ok(core.run('push', { face: floor.id, distance: FT * Math.sign(floor.normal[2]) }));
    const [solids, volume] = shape(core);
    assert.equal(solids, 1);
    assert.ok(Math.abs(volume - before - Math.PI * 36) < 0.02, `${volume - before}`);
});

test('a raised floor that is pushed down to the ground leaves an opening, says so, and can be drawn again', async () => {
    const core = await walls(9),
        floor = [
            [0.5, 0.5, 0],
            [19.5, 0.5, 0],
            [19.5, 13.5, 0],
            [0.5, 13.5, 0],
        ],
        draw = () => core.run('rectangle', { corners: floor.map((p) => ft(...p)) });
    await raise(core, [5, 7], 0, 1);
    const { id, normal } = over(core, 5, 7, 1);
    // what it meets at the other end, or beside it, leaves no opening
    const top = await createCore();
    await box(top, 0, 0, 10, 10, 1);
    await rectangle(
        top,
        level(2, 2, 4, 4, 1).map((p) => p.map((v) => v / FT)),
    );
    await raise(top, [3, 3], 1, 3);
    await raise(top, [3, 3], 3, 1);
    assert.deepEqual(shape(top), [1, 100]);
    const r = await core.run('push', { face: id, distance: -FT * Math.sign(normal[2]) });
    assert.match(r.message, /^The face came out on the other side, so an opening is left\./);
    assert.deepEqual([shape(core), over(core, 5, 7, 0)], [[1, 297], undefined]);
    // its four lines are there, but no face
    const drawn = await draw();
    assert.deepEqual([drawn.ok, drawn.message, drawn.value.faces.length], [true, '', 1]);
    assert.match((await draw()).message, /is there already, so nothing changed/);
    await raise(core, [5, 7], 0, 1);
    assert.deepEqual(shape(core), [1, 544]);
});

test('a door that is wider than a raised strip of floor behind it takes nothing out of that strip', async () => {
    const across = (x) => [
        [x, 0.5, 0],
        [x, 13.5, 0],
    ];
    const core = await walls(9, across(10), across(12));
    await raise(core, [11, 7], 0, 1);
    assert.deepEqual(shape(core), [1, 323]);
    await cut(core, 9, 13, 0, 7);
    assert.equal(shape(core)[1], 309);
});

test('while walls are pulled up, the view shows them with their floor, as the pull leaves them', async () => {
    const core = await walls(0, ACROSS),
        face = over(core, ...WALL, 0).id,
        { lines, ...shown } = await core.preview({ face, distance: 9 * FT });
    await ok(core.run('push', { face, distance: 9 * FT }));
    const [{ counts, solids, volume, problems }] = core.read().definitions;
    assert.deepEqual(shown, { counts, solids, volume, problems, paint: [] });
    assert.equal(lines.length, counts.edgeCount);
});

// ── A shape that touches a solid at one corner ──

test('a rectangle that touches a box at a corner makes its face in the same model, in one step', async () => {
    for (const [name, inGroup] of Object.entries({ 'in the model': false, 'in a moved group': true })) {
        const core = await createCore(),
            inside = inGroup ? await boxGroup(core, 0, 0, 10, 10, 8) : undefined,
            groups = inGroup ? 1 : 0;
        if (inside) await ok(core.run('transform', { instances: [inside], matrix: moveBy(0, 0, 2) }));
        else await box(core, 0, 0, 10, 10, 8);
        const id = inside ? core.read().instances[0].definition : 'root',
            before = model(core),
            steps = core.history().undo.length,
            z = inGroup ? 2 : 0;
        const r = await core.run('rectangle', { corners: level(10, 10, 14, 14, z), inside });
        assert.deepEqual([r.ok, r.message, r.value.faces.length], [true, '', 1], name);
        assert.deepEqual(shape(core, id, groups), [1, 800]);
        assert.ok(over(core, 12, 12, 0, id), 'where it was drawn');
        const drawn = model(core);
        await ok(core.undo());
        assert.equal(core.history().undo.length, steps);
        assert.deepEqual(model(core), before);
        await ok(core.redo());
        assert.deepEqual(model(core), drawn);
        const [face] = core.faces(id).filter((f) => f.id === r.value.faces[0]);
        await ok(core.run('push', { face: face.id, distance: 3 * FT * Math.sign(face.normal[2]), inside }));
        assert.deepEqual(shape(core, id, groups), [2, 848]);
    }
});

test('a shape around a solid gets a hole for it, as when it is drawn first, in one step', async () => {
    const ground = { corners: level(0, 0, 20, 20) };
    const areaOf = (outline) =>
        Math.abs(outline.reduce((sum, [x, y], i) => sum + x * outline.at(i - 1)[1] - y * outline.at(i - 1)[0], 0)) / 2;
    /** What is level with the ground, as areas in square feet. */
    const areas = (core) =>
        core
            .faces()
            .filter((f) => isLevelAt(f, 0))
            .map((f) => Math.round(f.holes.reduce((left, hole) => left - areaOf(hole), areaOf(f.outline)) / FT ** 2))
            .sort((a, b) => a - b);
    for (const [boxes, expected, volume] of /** @type {[number[][], number[], number][]} */ ([
        [[[5, 5, 10, 10]], [25, 375], 100],
        [
            [
                [5, 5, 10, 10],
                [12, 12, 15, 15],
            ],
            [9, 25, 366],
            136,
        ],
    ])) {
        const core = await createCore();
        for (const [x0, y0, x1, y1] of boxes) await box(core, x0, y0, x1, y1, 4);
        const before = model(core),
            r = await core.run('rectangle', ground);
        assert.deepEqual([r.ok, r.message, r.value.faces.length], [true, '', 1]);
        assert.deepEqual([shape(core), areas(core)], [[boxes.length, volume], expected]);
        const after = model(core);
        await ok(core.undo());
        assert.deepEqual(model(core), before, 'one step');
        await ok(core.redo());
        assert.deepEqual(model(core), after);
        // the next shape on the ground is made once
        assert.equal((await ok(core.run('rectangle', { corners: level(10, 5, 11, 8) }))).faces.length, 1);
    }
    // the same with a line for each side, around a room with its floor
    const core = await walls(9),
        corners = [
            [-5, -5, 0],
            [25, -5, 0],
            [25, 19, 0],
            [-5, 19, 0],
        ],
        edges = [];
    for (const [i, p] of corners.entries()) edges.push(...(await line(core, [p, corners[(i + 1) % 4]])));
    const r = await core.run('closeChain', { points: corners.map((p) => ft(...p)), edges });
    assert.deepEqual([r.ok, r.message, r.value.faces.length], [true, '', 1]);
    assert.deepEqual(areas(core), [280 - 247, 247, 720 - 280]);
    await raise(core, [5, 7], 0, 1);
    assert.deepEqual(shape(core), [1, 544]);
});

test('a rectangle around the tops of four walls covers the room, and is pulled up into a roof', async () => {
    const core = await walls(9);
    await rectangle(core, [
        [-1, -1, 9],
        [21, -1, 9],
        [21, 15, 9],
        [-1, 15, 9],
    ]);
    await raise(core, [-0.5, 7], 9, 10);
    assert.deepEqual(shape(core), [1, 297 + 22 * 16]);
    // what reaches over the walls goes again, and leaves no opening to speak of
    await raise(core, [-0.5, 7], 9, 10);
    assert.deepEqual(shape(core), [1, 297 + 20 * 14]);
});

test('a shape at a corner can be divided and built on like any other', async () => {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 8);
    await ok(core.run('rectangle', { corners: level(10, 10, 14, 14) }));
    await line(core, [
        [10, 10, 0],
        [14, 14, 0],
    ]);
    await ok(core.run('rectangle', { corners: level(14, 10, 18, 14) }));
    assert.equal(core.faces().length, 6 + 3);
    await raise(core, [13, 11], 0, 3);
    await raise(core, [16, 12], 0, 3);
    assert.deepEqual(shape(core), [2, 800 + 24 + 48]);
});

// ── Follow Me ──

const near = (p, q) => Math.hypot(...p.map((v, i) => v - q[i])) < 1e-6;
/** The edges that lie on a path, which the drawing can have divided. */
const along = (core, path, id) => {
    const points = path.map((p) => ft(...p)),
        length = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])),
        isOn = (p) => points.slice(1).some((b, i) => length(points[i], p) + length(p, b) < length(points[i], b) + 1e-9);
    return core.edges(id).flatMap((e) => ([e.start, e.middle, e.end].every(isOn) ? [e.id] : []));
};
/** Follow Me along a path, with the smallest face in the plane of the profile that has all its corners. */
const follow = (core, path, profile) => {
    const corners = profile.map((p) => ft(...p)),
        isIt = (f) =>
            corners.every((c) => f.outline.some((p) => near(p, c)))
            && f.outline.every((p) => Math.abs(p[1] - corners[0][1]) < 1e-6),
        [face] = core
            .faces()
            .filter(isIt)
            .sort((a, b) => a.outline.length - b.outline.length);
    return core.run('followMe', { path: along(core, path), profile: face.id });
};
/** An upright square of a foot in the front of a box, by its lower left corner. */
const square = (x, z) => [
    [x, 0, z],
    [x + 1, 0, z],
    [x + 1, 0, z + 1],
    [x, 0, z + 1],
];

for (const [what, size, profile, drawn, path, solids, volume] of /** @type {const} */ ([
    [
        'a pipe out of a wall',
        [4, 4, 8],
        square(1, 1),
        true,
        [
            [1.5, 0, 1.5],
            [1.5, -5, 1.5],
            [1.5, -5, 6],
        ],
        1,
        137.5,
    ],
    // a loose line through the solid that comes in: workaround 16
    [
        'a straight pipe',
        [4, 4, 8],
        square(1, 1),
        true,
        [
            [1.5, 0, 1.5],
            [1.5, -5, 1.5],
        ],
        1,
        133,
    ],
    [
        'a pipe out of a wall and back into it',
        [8, 4, 8],
        square(1, 1),
        true,
        [
            [1.5, 0, 1.5],
            [1.5, -5, 1.5],
            [6.5, -5, 1.5],
            [6.5, 0, 1.5],
        ],
        1,
        271,
    ],
    [
        'the whole end of a wall',
        [1, 10, 8],
        null,
        true,
        [
            [0, 0, 0],
            [0, -6, 0],
            [7, -6, 0],
        ],
        1,
        176,
    ],
    [
        'a groove along an edge',
        [4, 4, 8],
        square(3, 7),
        false,
        [
            [4, 0, 8],
            [4, 4, 8],
        ],
        1,
        124,
    ],
    [
        'a groove around a corner',
        [4, 4, 8],
        square(3, 7),
        false,
        [
            [4, 0, 8],
            [4, 4, 8],
            [0, 4, 8],
        ],
        1,
        121,
    ],
    [
        'a channel that stops inside',
        [4, 4, 8],
        square(1, 7),
        true,
        [
            [1.5, 0, 8],
            [1.5, 2, 8],
        ],
        1,
        126,
    ],
    [
        'a channel that cuts a solid in two',
        [4, 4, 1],
        square(1, 0),
        true,
        [
            [1.5, 0, 1],
            [1.5, 4, 1],
        ],
        2,
        12,
    ],
]))
    test(`Follow Me from a face of a solid makes ${what} a part of that solid: ${volume} ft³`, async () => {
        const core = await createCore();
        await box(core, 0, 0, ...size);
        if (profile) await rectangle(core, profile);
        if (drawn) await line(core, path);
        const before = model(core),
            whole = [
                [0, 0, 0],
                [size[0], 0, 0],
                [size[0], 0, size[2]],
                [0, 0, size[2]],
            ],
            r = await follow(core, path, profile ?? whole);
        assert.deepEqual([r.ok, r.message, r.value.faces], [true, '', []]);
        assert.deepEqual(shape(core), [solids, volume]);
        // the line through the middle of a pipe is loose, and stays
        const through = profile && volume > size[0] * size[1] * size[2];
        if (through) assert.equal(core.edges().filter((e) => e.wire).length, path.length - 1);
        const after = model(core);
        await ok(core.undo());
        assert.deepEqual(model(core), before, 'one step');
        await ok(core.redo());
        assert.deepEqual(model(core), after);
    });

test('what Follow Me makes is refused when it does not become a part of the solid, and nothing changes', async () => {
    // a kernel that leaves the two apart, and says that it joined them or cut one out of the other
    const apart = (made, { other }) => K.insert(made, { other }),
        core = await createCore({ kernel: { ...K, unite: apart, subtract: apart } });
    await box(core, 0, 0, 4, 4, 8);
    await rectangle(core, square(1, 1));
    for (const y of [-5, 2]) {
        const path = [
            [1.5, 0, 1.5],
            [1.5, y, 1.5],
        ];
        await line(core, path);
        const before = model(core),
            r = await follow(core, path, square(1, 1));
        assert.equal(r.ok, false);
        assert.match(r.message, /^Follow Me could not join what it makes to the solid that the profile is on\./);
        assert.deepEqual(model(core), before);
    }
});

test('a profile on a solid, which runs along the flat face in front of it, is joined to both', async () => {
    const core = await createCore();
    await rectangle(core, [
        [0, -6, 0],
        [4, -6, 0],
        [4, 4, 0],
        [0, 4, 0],
    ]);
    await line(core, [
        [0, 0, 0],
        [4, 0, 0],
    ]);
    await raise(core, [2, 2], 0, 8);
    // the beam lies on the flat face in front of the box
    const path = [
        [1.5, 0, 0.5],
        [1.5, -3, 0.5],
    ];
    await rectangle(core, square(1, 0));
    await line(core, path);
    const r = await follow(core, path, square(1, 0));
    assert.deepEqual([r.ok, r.message], [true, '']);
    const { solids, volume, problems } = core.read().definitions[0];
    assert.deepEqual([solids, ft3(volume), problems], [1, 4 * 4 * 8 + 3, 0]);
    // the beam stands in the flat face, which a line from it to the edge divides no more than one line can
    const front = core.faces().filter((f) => f.outline.every((p) => Math.abs(p[2]) < 1e-9) && f.normal[2] > 0.5);
    assert.deepEqual([front.length, front[0].outline.length], [1, 8]);
});

const RIM = [
    [0, 0, 1],
    [12, 0, 1],
    [12, 8, 1],
    [0, 8, 1],
    [0, 0, 1],
];
test('Follow Me from a face of its own makes a solid of its own in the edited model', async () => {
    for (const inGroup of [false, true]) {
        const core = await createCore(),
            inside = inGroup ? await boxGroup(core, 0, 0, 12, 8, 1) : undefined,
            groups = inGroup ? 1 : 0;
        if (!inside) await box(core, 0, 0, 12, 8, 1);
        const id = inside ? core.read().instances[0].definition : 'root',
            [face] = await rectangle(
                core,
                [
                    [6, 0, 1],
                    [6, -1, 1],
                    [6, -1, 2],
                    [6, 0, 2],
                ],
                inside,
            );
        const r = await core.run('followMe', { path: along(core, RIM, id), profile: face, inside });
        assert.deepEqual([r.ok, r.message, r.value.faces.length], [true, '', 16]);
        assert.deepEqual(shape(core, id, groups), [2, 140], 'the box, and a molding that is not united with it');
        assert.equal(
            core.faces(id).find((f) => f.id === face),
            undefined,
            'the profile is gone',
        );
    }
});

test('what Follow Me made can be made a group, and then it holds that solid alone', async () => {
    const core = await createCore();
    await box(core, 0, 0, 12, 8, 1);
    const [profile] = await rectangle(core, [
            [6, 0, 1],
            [6, -1, 1],
            [6, -1, 2],
            [6, 0, 2],
        ]),
        { faces } = await ok(core.run('followMe', { path: along(core, RIM), profile }));
    await ok(core.run('makeGroup', { faces }));
    const [{ definition }] = core.read().instances;
    assert.deepEqual(shape(core, 'root', 1), [1, 96]);
    assert.deepEqual(shape(core, definition, 1), [1, 44]);
});

test('Follow Me keeps the paint of the solid that it joins', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 8);
    const top = faceToward(core, UP).id;
    await ok(core.run('paint', { faces: [top], color: '#336699' }));
    await rectangle(core, square(1, 1));
    const path = [
        [1.5, 0, 1.5],
        [1.5, -5, 1.5],
    ];
    await line(core, path);
    await ok(follow(core, path, square(1, 1)));
    assert.deepEqual(
        core.faces().flatMap((f) => (f.color ? [[f.id, f.color]] : [])),
        [[top, '#336699']],
    );
});
