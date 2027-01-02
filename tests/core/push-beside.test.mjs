// A push of a face with others in its plane: they stay where they are, joined to the solid that the push makes, also the
// floor inside a ring (ADR-0050, ADR-0051). Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FT, ft, ft3, level, model, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const whole = (core, id = 'root') => {
    const { solids, volume, problems, counts } = core.read().definitions.find((d) => d.id === id);
    return {
        solids,
        volume: volume === null ? null : Number(ft3(volume).toFixed(2)),
        problems,
        faces: counts.faceCount,
        edges: counts.edgeCount,
    };
};
const solid = (core, volume, id = 'root') => {
    const { solids, volume: is, problems } = whole(core, id);
    assert.deepEqual({ solids, volume: is, problems }, { solids: 1, volume, problems: 0 });
};
/** A shape that is one solid with nothing on it. */
const closed = (core, id = 'root') => assert.deepEqual(core.read().definitions.find((d) => d.id === id).closed, [true]);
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
for (const [what, make, pick, height, volume, flat] of /** @type {const} */ ([
    ['a ring around a whole floor', () => ring(), withHole, 9, 297, 1],
    ['a ring around a floor in two: BUG-9', () => ring(ACROSS), withHole, 9, 297, 2],
    ['a ring around a floor in four', () => ring(ACROSS, ALONG), withHole, 9, 297, 4],
    ['one half of a square: BUG-9', () => divided(10, 10, HALF), withoutHole, 3, 150, 1],
    ['a square inside a square', squareInSquare, withoutHole, 3, 48, 1],
    ['the face around that square', squareInSquare, withHole, 3, 252, 1],
])) {
    test(`a push of ${what} gives a closed solid of ${volume} ft³, either way, in one undo step`, async () => {
        for (const way of [1, -1]) {
            const core = await make(),
                before = model(core),
                steps = core.history().undo.length,
                face = pick(core);
            assert.equal(await pushed(core, face, way * height), '');
            solid(core, volume);
            const end = way * height * Math.sign(face.normal[2]),
                isLevel = (f) => f.outline.every((p) => Math.abs(p[2] - end * FT) < 1e-6);
            assert.equal(core.faces().filter(isLevel).length, 1, 'the way the face looked');
            assert.deepEqual(groups(core), []);
            // what was beside the face is still there: one of the faces at the ground is the bottom of the solid
            const atGround = (f) => f.outline.every((p) => Math.abs(p[2]) < 1e-6);
            assert.equal(core.faces().filter(atGround).length, flat + 1);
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
            { id } = withHole(core),
            before = core.faces().length;
        if (copy) await ok(core.run('transform', { entities: [id], matrix: moveBy(30, 0, 0), copy }));
        else await ok(core.run('makeGroup', { faces: [id] }));
        const { selected, instances } = { selected: core.selected().faces, ...core.read() };
        const faces = copy ? core.faces().filter((f) => selected.includes(f.id)) : core.faces(instances[0].definition);
        assert.equal(instances.length, copy ? 0 : 1);
        assert.deepEqual(
            faces.map((f) => f.holes.length),
            [1],
            copy ? 'the copy' : 'the group',
        );
        if (copy) assert.equal(core.faces().length, before + 1, 'no face but the ring');
    }
});

test('a ring whose hole holds a face that stands upright moves nothing into a group', async () => {
    const core = await squareInSquare();
    await ok(core.run('erase', { entities: [withoutHole(core).id] }));
    await ok(core.run('rectangle', { corners: [ft(3, 3, 0), ft(7, 3, 0), ft(7, 3, 4), ft(3, 3, 4)] }));
    assert.equal(await pushed(core, withHole(core), 3), '');
    solid(core, 252);
    assert.deepEqual(groups(core), []);
});

// Circles drawn without the face that they lie on, as when the first point is not on a face of the model.
const circle = (core, x, y, radius) => ok(core.run('circle', { center: ft(x, y, 0), radius: radius * FT, normal: UP }));

// ── Floors divided into rooms, pulled one after another ──

const inRing = (ring, /** @type {number[]} */ [x, y]) => {
    let inside = false;
    ring.forEach(([xa, ya], i) => {
        const [xb, yb] = ring.at(i - 1);
        if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
    });
    return inside;
};
/** The level face over a point at a height, which is the ground unless `z` says another. */
const on = (core, x, y, id = 'root', z = 0) =>
    core
        .faces(id)
        .find(
            (f) =>
                f.flat
                && f.outline.every((p) => Math.abs(p[2] - z * FT) < 1e-6)
                && inRing(f.outline, ft(x, y))
                && !f.holes.some((hole) => inRing(hole, ft(x, y))),
        );
const pull = (core, /** @type {readonly number[]} */ [x, y], height, options = {}) => {
    const face = on(core, x, y);
    return pushed(core, face, height * Math.sign(face.normal[2]), options);
};
/** The whole surface of a shape with straight edges, in square feet. A wall left inside makes it larger. */
const surface = (core) => {
    const area = (ring) => {
        const sum = [0, 0, 0];
        ring.forEach((a, i) => {
            const b = ring.at(i - 1);
            for (const k of [0, 1, 2]) sum[k] += a[(k + 1) % 3] * b[(k + 2) % 3] - a[(k + 2) % 3] * b[(k + 1) % 3];
        });
        return Math.hypot(...sum) / 2;
    };
    const total = core.faces().reduce((s, f) => s + area(f.outline) - f.holes.reduce((h, r) => h + area(r), 0), 0);
    return Number((total / FT ** 2).toFixed(2));
};

/** Rooms of 5' by 5' in rows. */
const rooms = (columns, rows) => ({
    draw: () =>
        divided(
            5 * columns,
            5 * rows,
            ...[...Array(columns - 1).keys()].map((i) => [
                [5 * i + 5, 0],
                [5 * i + 5, 5 * rows],
            ]),
            ...[...Array(rows - 1).keys()].map((i) => [
                [0, 5 * i + 5],
                [5 * columns, 5 * i + 5],
            ]),
        ),
    at: [...Array(columns * rows).keys()].map((i) => [5 * (i % columns) + 2, 5 * Math.floor(i / columns) + 2]),
    /** What the surface should be when each room has its height. */
    surface: (heights) =>
        heights.reduce((sum, height, i) => {
            const beside = [
                i % columns ? i - 1 : -1,
                (i + 1) % columns ? i + 1 : -1,
                i - columns,
                i + columns < heights.length ? i + columns : -1,
            ];
            return sum + 50 + beside.reduce((s, n) => s + 5 * Math.max(0, height - (heights[n] ?? 0)), 0);
        }, 0),
});
const OTHER = [8, 5, 11, 3, 6, 9];

// In the orders 4321 and 654312 the last room fills a corner between two that touch only along a line: workaround 13.
for (const [name, columns, rows, orders] of /** @type {const} */ ([
    ['two', 2, 1, ['12', '21']],
    ['three', 3, 1, ['123', '213', '312']],
    ['four', 2, 2, ['1234', '4321', '4231', '2413']],
    ['five', 5, 1, ['24135']],
    ['six', 3, 2, ['123456', '654312', '654123', '351624']],
]))
    test(`a floor of ${name} rooms, pulled up and down in some orders, is one solid without a wall inside`, async () => {
        const floor = rooms(columns, rows);
        for (const order of orders)
            for (const [way, heights] of /** @type {const} */ ([
                [1, floor.at.map(() => 8)],
                [1, OTHER.slice(0, floor.at.length)],
                [-1, OTHER.slice(0, floor.at.length)],
            ])) {
                const core = await floor.draw(),
                    what = `${order}, to ${way * heights[0]}', ${way * heights[1]}' …`;
                let volume = 0;
                for (const i of [...order].map((n) => Number(n) - 1)) {
                    assert.equal(await pull(core, floor.at[i], way * heights[i]), '', what);
                    volume += 25 * heights[i];
                    assert.equal(whole(core).volume, volume, what);
                    assert.equal(whole(core).problems, 0, what);
                }
                solid(core, volume);
                closed(core);
                assert.deepEqual(groups(core), [], what);
                assert.equal(surface(core), floor.surface(heights), what);
                if (heights.every((h) => h === 8)) {
                    const { faces, edges } = whole(core);
                    assert.deepEqual([faces, edges], [6, 12], what);
                }
            }
    });

/** Raise a room that is a box already, from one height to another. */
const raise = (core, /** @type {number[]} */ [x, y], from, to) => pushed(core, on(core, x, y, 'root', from), to - from);

/** Four rooms, two by two, are pulled up to some heights. Then the first is raised to another. */
async function raiseFirst(/** @type {number[]} */ order, /** @type {number[]} */ heights, /** @type {number} */ to) {
    const floor = rooms(2, 2),
        core = await floor.draw(),
        what = `${order}, heights ${heights}, the first to ${to}'`;
    for (const i of order.map((n) => n - 1)) if (heights[i]) await pull(core, floor.at[i], heights[i]);
    const was = model(core),
        after = heights.with(0, to);
    assert.equal(await raise(core, floor.at[0], heights[0], to), '', what);
    solid(
        core,
        after.reduce((sum, height) => sum + 25 * height, 0),
    );
    // a room that is still flat has one side, and `surface` counts two
    assert.equal(surface(core), floor.surface(after) - 25 * after.filter((height) => !height).length, what);
    await ok(core.undo());
    assert.deepEqual(model(core), was, what);
}
test('a room that is a box already fills the corner between two higher ones without a wall inside', async () => {
    for (const order of [
        [1, 2, 3, 4],
        [2, 3, 1, 4],
        [4, 2, 3, 1],
        [2, 1, 4, 3],
    ])
        for (const last of [0, 5, 8]) for (const to of [8, 10]) await raiseFirst(order, [5, 8, 8, last], to);
});

test('a room that reaches over two sides of others joins both when it is raised level with them', async () => {
    const core = await divided(
        16,
        8,
        [
            [0, 6],
            [16, 6],
        ],
        [
            [12, 0],
            [12, 6],
        ],
        [
            [13, 0],
            [13, 6],
        ],
        [
            [9, 0],
            [9, 6],
        ],
        [
            [12, 6],
            [12, 8],
        ],
    );
    const [narrow, side, large, corner] = [
        [10.5, 3],
        [14.5, 3],
        [6, 7],
        [14, 7],
    ];
    await pull(core, narrow, 8);
    await pull(core, large, 3);
    await pull(core, side, 8);
    await raise(core, large, 3, 5);
    await pull(core, corner, 8);
    await raise(core, narrow, 8, 11);
    await raise(core, large, 5, 8);
    solid(core, 18 * 11 + (18 + 24 + 8) * 8);
    assert.equal(on(core, large[0], large[1], 'root', 5), undefined, 'nothing is left at the height before');
});

const inL = [
    [5, 0],
    [5, 5],
    [10, 5],
];
for (const [name, draw, at, areas] of /** @type {const} */ ([
    [
        'two triangles',
        () =>
            divided(10, 10, [
                [0, 0],
                [10, 10],
            ]),
        [
            [7, 2],
            [2, 7],
        ],
        [50, 50],
    ],
    [
        'an L and a room in its corner',
        async () => {
            const core = await divided(10, 10);
            await ok(core.run('line', { points: inL.map((p) => ft(...p, 0)) }));
            return core;
        },
        [
            [2, 5],
            [7, 2],
        ],
        [75, 25],
    ],
    [
        'a square inside a square',
        squareInSquare,
        [
            [5, 5],
            [1, 1],
        ],
        [16, 84],
        'the inner one first',
    ],
]))
    test(`a floor of ${name} is one plain box at one height, and one solid at two`, async () => {
        for (const order of name.startsWith('a square')
            ? [[0, 1]]
            : [
                  [0, 1],
                  [1, 0],
              ])
            for (const heights of [
                [8, 8],
                [8, 5],
                [-5, -8],
            ]) {
                const core = await draw();
                for (const i of order) assert.equal(await pull(core, at[i], heights[i]), '');
                solid(core, areas[0] * Math.abs(heights[0]) + areas[1] * Math.abs(heights[1]));
                closed(core);
                assert.deepEqual(groups(core), []);
                if (heights[0] === heights[1]) assert.deepEqual([whole(core).faces, whole(core).edges], [6, 12]);
            }
    });

const BOX = { solids: 1, volume: 800, problems: 0, faces: 6, edges: 12 };
// The kernel leaves a curved line between two faces at one height (workaround 14).
test('a round shape and the floor around it are one plain box at one height', async () => {
    const shapes = {
        circle: (core) => ok(core.run('circle', { center: ft(5, 5, 0), radius: 2 * FT, normal: UP })),
        arch: (core) => ok(core.run('arc', { start: ft(3, 0, 0), end: ft(7, 0, 0), bulge: ft(5, 2, 0) })),
    };
    for (const [name, draw] of Object.entries(shapes)) {
        const core = await divided(10, 10);
        await draw(core);
        const [inner, around] = core.faces().sort((a, b) => a.edges.length - b.edges.length);
        await pushed(core, inner, 8 * Math.sign(inner.normal[2]));
        assert.equal(whole(core).solids, 1, name);
        assert.equal(await pushed(core, around, 8 * Math.sign(around.normal[2])), '');
        assert.deepEqual(whole(core), BOX, name);
        closed(core);
    }
});

test('an arch in a room, with its straight sides, leaves no line between the tops at one height', async () => {
    for (const first of [0, 1]) {
        const core = await divided(
            10,
            10,
            [
                [3, 0],
                [3, 4],
            ],
            [
                [7, 0],
                [7, 4],
            ],
        );
        await ok(core.run('arc', { start: ft(3, 4, 0), end: ft(7, 4, 0), bulge: ft(5, 6, 0) }));
        const faces = core.faces().sort((a, b) => (a.edges.length - b.edges.length) * (first ? 1 : -1));
        for (const face of faces) await pushed(core, face, 8 * Math.sign(face.normal[2]));
        assert.deepEqual(whole(core), BOX);
        closed(core);
    }
});

// The kernel takes both faces away with a line between them where one has an arc among its four sides (kernel requests).
test('a curved line that cannot go without the faces beside it stays, and the solid with it', async () => {
    const core = await divided(10, 10);
    for (const y of [3, 7])
        await ok(core.run('arc', { start: ft(0, y, 0), end: ft(10, y, 0), bulge: ft(5, y + 2, 0) }));
    const faces = ['1', '5', '9'].map((y) => on(core, 9.9, Number(y)));
    for (const i of [1, 0, 2]) await pushed(core, faces[i], 8 * Math.sign(faces[i].normal[2]));
    solid(core, 800);
    closed(core);
});

test('a ring whose floor was pulled first joins it, whole or in two', async () => {
    const core = await ring(ACROSS);
    await pull(core, [5, 5], 9);
    assert.equal(await pull(core, [0.2, 5], 9), '');
    assert.deepEqual(groups(core), []);
    await pull(core, [15, 5], 9);
    assert.deepEqual(whole(core), { ...BOX, volume: 2520 });
});

test('two halves of a floor beside a box become one solid with it', async () => {
    const core = await divided(10, 10);
    await pull(core, [5, 5], 8);
    await ok(core.run('rectangle', { corners: level(10, 0, 20, 10) }));
    await ok(core.run('line', { points: [ft(15, 0, 0), ft(15, 10, 0)] }));
    assert.equal(await pull(core, [12, 5], 5), '');
    assert.deepEqual(whole(core).solids, 1);
    assert.equal(await pull(core, [17, 5], 8), '');
    solid(core, 800 + 250 + 400);
    closed(core);
});

test('a cut through a whole box still leaves two solids', async () => {
    const core = await divided(10, 10);
    await pull(core, [5, 5], 8);
    await ok(core.run('rectangle', { corners: [ft(4, 0, 0), ft(6, 0, 0), ft(6, 0, 8), ft(4, 0, 8)] }));
    const isCut = (f) => f.outline.every(([x, y]) => x > 3.9 * FT && x < 6.1 * FT && y < 0.1 * FT);
    assert.equal(await pushed(core, core.faces().find(isCut), -10), '');
    assert.deepEqual([whole(core).solids, whole(core).volume], [2, 640]);
});

test('a half that is pulled level later loses the line between the tops', async () => {
    const core = await divided(10, 10, HALF);
    await pull(core, [2, 5], 8);
    await pull(core, [8, 5], 5);
    const top = core.faces().find((f) => f.normal[2] > 0.9 && f.outline.every((p) => Math.abs(p[2] - 5 * FT) < 1e-6));
    assert.equal(await pushed(core, top, 3), '');
    assert.deepEqual(whole(core), BOX);
});

test('what is pulled keeps its paint, whichever way it is made, and its walls and bottom have none', async () => {
    const PAINT = ['#a8482e', '#7a8f5a', '#c9a27a', '#4f6d7a'];
    for (const order of ['1234', '4321', '4231', '2314']) {
        const floor = rooms(2, 2),
            core = await floor.draw();
        for (const [i, [x, y]] of floor.at.entries())
            await ok(core.run('paint', { faces: [on(core, x, y).id], color: PAINT[i] }));
        for (const i of [...order].map((n) => Number(n) - 1)) await pull(core, floor.at[i], OTHER[i]);
        const painted = core.faces().filter((f) => f.color);
        assert.deepEqual(
            Object.fromEntries(painted.map((f) => [Math.round(f.outline[0][2] / FT), f.color])),
            Object.fromEntries(PAINT.map((color, i) => [OTHER[i], color])),
            order,
        );
        assert.equal(painted.length, 4, order);
    }
});

test('where tops become one, the paint of the face that was pushed last stays, whichever way it was made', async () => {
    const PAINT = ['#a8482e', '#7a8f5a', '#c9a27a'];
    const tops = (core) => core.faces().flatMap((f) => (f.color && f.outline[0][2] > 1 ? [f.color] : []));
    for (const order of ['123', '213', '132', '321']) {
        const floor = rooms(3, 1),
            core = await floor.draw();
        for (const [i, [x, y]] of floor.at.entries())
            await ok(core.run('paint', { faces: [on(core, x, y).id], color: PAINT[i] }));
        const up = [];
        for (const i of [...order].map((n) => Number(n) - 1)) {
            await pull(core, floor.at[i], 8);
            // a top that touches no other one stays as it is
            const isApart = up.length === 1 && Math.abs(i - up[0]) > 1;
            assert.deepEqual(tops(core).sort(), (isApart ? [PAINT[up[0]], PAINT[i]] : [PAINT[i]]).sort(), order);
            up.push(i);
        }
    }
    // a face without paint takes the color of the one that it becomes a part of
    const plain = await divided(10, 10, HALF);
    await ok(plain.run('paint', { faces: [on(plain, 2, 5).id], color: PAINT[0] }));
    for (const x of [2, 8]) await pull(plain, [x, 5], 8);
    assert.deepEqual(tops(plain), [PAINT[0]]);
    // and the same across a curved line, which goes after the push
    const round = await divided(10, 10);
    await circle(round, 5, 5, 2);
    const arched = async () => {
        const core = await divided(10, 10);
        await ok(core.run('arc', { start: ft(0, 5, 0), end: ft(10, 5, 0), bulge: ft(5, 7, 0) }));
        return core;
    };
    const halves = (core) => [on(core, 9.9, 1), on(core, 9.9, 9)];
    const first = await arched(),
        second = await arched();
    for (const { core, faces } of [
        { core: round, faces: [withoutHole(round), withHole(round)] },
        { core: first, faces: halves(first) },
        { core: second, faces: halves(second).reverse() },
    ]) {
        for (const [i, face] of faces.entries()) await ok(core.run('paint', { faces: [face.id], color: PAINT[i] }));
        for (const face of faces) await pushed(core, face, 8 * Math.sign(face.normal[2]));
        assert.deepEqual(tops(core), [PAINT[1]]);
        assert.deepEqual(whole(core), BOX);
    }
});

test('a pull is one step for Undo, and a typed height corrects it, whichever way it was made', async () => {
    // the last room of each: beside open faces, beside both, beside solids alone, and in a corner between two that only touch
    for (const order of ['1', '12', '1234', '4321']) {
        const floor = rooms(2, 2),
            core = await floor.draw(),
            [last, ...before] = [...order].map((n) => Number(n) - 1).reverse(),
            volume = before.reduce((sum, i) => sum + 25 * OTHER[i], 0);
        for (const i of before.reverse()) await pull(core, floor.at[i], OTHER[i]);
        const flat = model(core),
            steps = core.history().undo.length,
            face = on(core, ...floor.at[last]),
            way = Math.sign(face.normal[2]);
        await pushed(core, face, 7 * way);
        const pulled = model(core);
        await pushed(core, face, OTHER[last] * way, { correct: true });
        solid(core, volume + 25 * OTHER[last]);
        const corrected = model(core);
        const refused = await core.run('push', { face: face.id, distance: 1e-7, correct: true });
        assert.deepEqual([refused.ok, refused.message], [false, 'Offset needs a distance other than zero.']);
        assert.deepEqual(model(core), corrected, order);
        assert.equal(core.history().undo.length, steps + 1);
        await ok(core.undo());
        assert.deepEqual(model(core), flat, order);
        await pushed(core, face, 7 * way);
        assert.deepEqual(model(core), pulled, order);
        await ok(core.undo());
        await ok(core.redo());
        assert.deepEqual(model(core), pulled, order);
    }
});

/** Whether each of some straight lines runs along others, however these are divided. */
const runAlong = (lines, others) => {
    const between = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])),
        isOn = (p) =>
            others.some((o) => Math.abs(between(o.start, p) + between(p, o.end) - between(o.start, o.end)) < 1e-9);
    return lines.every(({ start, middle, end }) => [start, middle, end].every(isOn));
};

test('the preview of a pull shows what the pull makes, and changes nothing', async () => {
    for (const [order, draw] of /** @type {const} */ ([
        ['1', rooms(2, 2).draw],
        ['12', rooms(2, 2).draw],
        ['1234', rooms(2, 2).draw],
        ['4321', rooms(2, 2).draw],
    ])) {
        const { at } = rooms(2, 2),
            core = await draw(),
            [last, ...before] = [...order].map((n) => Number(n) - 1).reverse();
        for (const i of before.reverse()) await pull(core, at[i], OTHER[i]);
        const face = on(core, ...at[last]),
            distance = OTHER[last] * FT * Math.sign(face.normal[2]);
        await ok(core.run('paint', { faces: [face.id], color: '#a8482e' }));
        const was = core.save(),
            shown = await core.preview({ face: face.id, distance });
        assert.equal(core.save(), was);
        await ok(core.run('push', { face: face.id, distance }));
        // the pull then joins the flat faces beside it, which divides lines and makes one of two, but moves and draws none
        const { lines, counts: seen, ...rest } = shown,
            { counts, solids, volume, problems } = core.read().definitions[0];
        assert.deepEqual(rest, { solids, volume, problems, paint: ['#a8482e'] }, order);
        assert.equal(seen.faceCount, counts.faceCount, order);
        assert.ok(runAlong(lines, core.edges()) && runAlong(core.edges(), lines), order);
    }
    const core = await divided(10, 10, HALF);
    await assert.rejects(core.preview({ face: core.faces()[0].id, distance: 1e-7 }), {
        message: 'Offset needs a distance other than zero.',
    });
});

test('inside a group a half is pulled in every copy of it, and no group is made', async () => {
    const core = await divided(10, 10, HALF);
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) })),
        { definition } = core.read().instances[0];
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(20, 0, 0), copy: true }));
    const before = model(core);
    assert.equal(await pushed(core, on(core, 2, 5, definition), 3, { inside: instance }), '');
    solid(core, 150, definition);
    assert.deepEqual(
        core.read().instances.map((i) => i.definition),
        [definition, definition],
    );
    await ok(core.undo());
    assert.deepEqual(model(core), before);
});

test('in a stretched group both halves are pulled into one box', async () => {
    const core = await divided(10, 10, HALF);
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) })),
        { definition } = core.read().instances[0];
    const twice = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    await ok(core.run('transform', { instances: [instance], matrix: twice }));
    for (const x of [2, 8]) {
        const face = on(core, x, 5, definition);
        assert.equal(await pushed(core, face, 8 * Math.sign(face.normal[2]), { inside: instance }), '');
    }
    assert.deepEqual(whole(core, definition), BOX);
});

test('a window and a door can be cut into a box with a flat half on it', async () => {
    const core = await divided(20, 10, [
        [10, 0],
        [10, 10],
    ]);
    await pull(core, [5, 5], 8);
    for (const [x, z, volume] of [
        [2, 3, 796],
        [6, 0, 792],
    ]) {
        const corners = [ft(x, 0, z), ft(x + 2, 0, z), ft(x + 2, 0, z + 2), ft(x, 0, z + 2)];
        const [face] = (await ok(core.run('rectangle', { corners }))).faces;
        assert.equal(await pushed(core, { id: face }, -1), '');
        solid(core, volume);
    }
    assert.equal(await pull(core, [15, 5], 8), '');
    solid(core, 1592);
    closed(core);
});

test('a loose line on a half stays where it is, and the pull still gives a solid', async () => {
    for (const points of [
        [
            [5, 5],
            [8, 5],
        ],
        [
            [0, 5],
            [3, 5],
        ],
        [
            [10, 5],
            [14, 5],
            [14, 8],
        ],
    ]) {
        const core = await divided(10, 10, HALF);
        await ok(core.run('line', { points: points.map((p) => ft(...p, 0)) }));
        const before = model(core);
        assert.equal(await pull(core, [2, 2], 3), '');
        solid(core, 150);
        assert.equal(core.edges().filter((e) => e.wire).length, points.length - 1);
        assert.deepEqual(groups(core), []);
        await ok(core.undo());
        assert.deepEqual(model(core), before);
    }
});

test('faces that only touch at a corner, or that a line joins, stay beside the solid', async () => {
    const core = await divided(10, 10);
    await ok(core.run('rectangle', { corners: level(10, 10, 14, 14) }));
    assert.equal(await pull(core, [5, 5], 3), '');
    solid(core, 300);
    const joined = await divided(5, 5);
    await ok(joined.run('rectangle', { corners: level(10, 0, 15, 5) }));
    await ok(joined.run('line', { points: [ft(5, 2, 0), ft(10, 2, 0)] }));
    assert.equal(await pull(joined, [2, 2], 3), '');
    solid(joined, 75);
    assert.deepEqual([groups(core), groups(joined)], [[], []]);
});

test('a drawing of circles and lines over each other gives a solid wherever it is pulled', async () => {
    const drawings = {
        'five faces': async () => {
            const core = await divided(12, 12);
            await ok(core.run('rectangle', { corners: level(6, 9, 8, 11) }));
            await circle(core, 8, 9, 3);
            await ok(core.run('line', { points: [ft(7, 0, 0), ft(8, 12, 0)] }));
            return core;
        },
        'three faces': async () => {
            const core = await divided(12, 12);
            await circle(core, 9, 5, 3);
            await circle(core, 5, 5, 1);
            return core;
        },
    };
    for (const [name, draw] of Object.entries(drawings)) {
        const { length } = (await draw()).faces();
        for (let i = 0; i < length; i++) {
            const core = await draw();
            await pushed(core, core.faces()[i], 3);
            assert.equal(whole(core).solids, 1, `${name}, face ${i}`);
        }
        const core = await draw();
        await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
        assert.equal(core.faces(core.read().instances[0].definition).length, length);
    }
});

// ── What a cut leaves on a flat face: workaround 15 ──

/** A box of 10' by 4' by 8' that stands in the middle of a floor of 20' by 14' and is joined to it, with lines on the floor. */
async function boxInFloor(...lines) {
    const core = await divided(20, 14);
    await ok(core.run('rectangle', { corners: level(5, 5, 15, 9) }));
    for (const points of lines) await ok(core.run('line', { points: points.map((p) => ft(...p, 0)) }));
    await pull(core, [10, 7], 8);
    return core;
}
/** An opening of 4' through the front of that box, from a height to 7' over the ground, pushed by a depth. */
async function cutThrough(core, depth, from = 0) {
    const corners = [ft(8, 5, from), ft(12, 5, from), ft(12, 5, 7), ft(8, 5, 7)],
        [face] = (await ok(core.run('rectangle', { corners }))).faces,
        { normal } = core.faces().find((f) => f.id === face),
        before = model(core);
    assert.equal(await pushed(core, { id: face }, depth * Math.sign(normal[1])), '');
    return before;
}
const areaOf = ({ outline, holes }) => {
    const area = (ring) =>
        Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring.at(i - 1)[1] - ring.at(i - 1)[0] * y, 0)) / 2;
    return Number(((area(outline) - holes.reduce((sum, hole) => sum + area(hole), 0)) / FT ** 2).toFixed(2));
};

test('a door through a box in a floor leaves the floor behind it whole, also when it is pushed too far', async () => {
    for (const depth of [4, 6]) {
        const core = await boxInFloor(),
            before = await cutThrough(core, depth),
            steps = core.history().undo.length;
        solid(core, 320 - 112);
        assert.equal(areaOf(on(core, 10, 9.1)), 280 - 40, `pushed by ${depth}'`);
        const after = model(core);
        await ok(core.undo());
        assert.equal(core.history().undo.length, steps - 1);
        assert.deepEqual(model(core), before);
        await ok(core.redo());
        assert.deepEqual(model(core), after);
        // and the floor can be raised as one
        await pull(core, [1, 1], 3);
        solid(core, 320 - 112 + 240 * 3);
    }
});

test('the preview of a door shows the floor behind it as the push leaves it', async () => {
    const core = await boxInFloor(),
        corners = [ft(8, 5, 0), ft(12, 5, 0), ft(12, 5, 7), ft(8, 5, 7)],
        [face] = (await ok(core.run('rectangle', { corners }))).faces,
        distance = 4 * FT * Math.sign(core.faces().find((f) => f.id === face).normal[1]),
        { counts } = await core.preview({ face, distance });
    await ok(core.run('push', { face, distance }));
    assert.deepEqual(counts, core.read().definitions[0].counts);
});

test('lines on the floor that a door is cut across stay where they are, each in one piece', async () => {
    /** @type {[number[][], number[]][]} */
    const cases = [
        // one that divides the floor behind the box, and one that goes on from the side of the door
        [
            [
                [0, 9.25],
                [20, 9.25],
            ],
            [95, 145],
        ],
        [
            [
                [8, 9],
                [8, 14],
            ],
            [240],
        ],
        // loose ones: the cut takes a part of them away
        [
            [
                [10, 9],
                [10, 14],
            ],
            [240],
        ],
        [
            [
                [10, 9.1],
                [10, 13],
            ],
            [240],
        ],
        [
            [
                [5, 9],
                [20, 14],
            ],
            [240],
        ],
    ];
    for (const [points, areas] of cases)
        for (const depth of [4, 6]) {
            const core = await boxInFloor(points),
                wanted = points.map((p) => ft(...p, 0)),
                isEnd = (/** @type {number[]} */ p, /** @type {number[]} */ w) =>
                    p.every((v, i) => Math.abs(v - w[i]) < 1e-9),
                isThere = () =>
                    core.edges().filter(({ start, end }) => wanted.every((w) => isEnd(start, w) || isEnd(end, w)))
                        .length;
            assert.equal(isThere(), 1);
            await cutThrough(core, depth);
            assert.equal(isThere(), 1, `to ${points[1]}, pushed by ${depth}'`);
            const ground = core.faces().filter((f) => f.outline.every((p) => Math.abs(p[2]) < 1e-6)),
                sizes = ground.map(areaOf).sort((a, b) => a - b);
            assert.deepEqual(sizes, [12, 12, ...areas], 'the bottom of the box beside the door, and the floor');
        }
});

test('an opening that ends above the floor changes nothing on it', async () => {
    const core = await boxInFloor(),
        floor = on(core, 1, 1);
    await cutThrough(core, 4, 1);
    solid(core, 320 - 96);
    assert.deepEqual(on(core, 1, 1), floor);
});
