// Solids that stand on a flat face beside the other one, such as the floor inside walls. The kernel lets no two faces lie on each
// other, and joins no flat face to a solid that is united beside it. So Plumbline cuts the place of the solid out of the
// floor first, and moves the floor back in afterwards (workarounds 19 to 21).
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, FT, ft, ft3, level, model, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const RED = '#ff0000',
    GREEN = '#00ff00';

const isLevelAt = (f, z) => f.outline.every((p) => Math.abs(p[2] - z * FT) < 1e-6);
/** Walls a foot thick around a floor. The numbers are feet. */
async function room(core, x0, y0, x1, y1, height = 3) {
    const there = new Set(core.faces().map((f) => f.id));
    await ok(core.run('rectangle', { corners: level(x0, y0, x1, y1) }));
    const [drawn] = core.faces().filter((f) => !there.has(f.id));
    await ok(core.run('inset', { face: drawn.id, distance: FT }));
    const [walls] = core.faces().filter((f) => !there.has(f.id) && f.holes.length);
    await ok(core.run('push', { face: walls.id, distance: height * FT * Math.sign(walls.normal[2]) }));
}
/** A house 10' by 10' and 8' high that stands on a piece of ground. */
async function houseOnGround(core) {
    await box(core, 0, 0, 10, 10, 8);
    await ok(core.run('rectangle', { corners: level(-5, -5, 25, 15) }));
}
const line = (core, ...points) => ok(core.run('line', { points: points.map((p) => ft(...p)), closed: false }));
const areaOf = (/** @type {number[][]} */ outline) =>
    Math.abs(outline.reduce((sum, [x, y], i) => sum + x * outline.at(i - 1)[1] - outline.at(i - 1)[0] * y, 0)) / 2;
const squareFeet = (f) => f.holes.reduce((left, hole) => left - areaOf(hole), areaOf(f.outline)) / FT ** 2;
const sum = (list) => list.reduce((all, one) => all + one, 0);
/** The square feet of all level faces at the ground: the bottoms of the solids, and what is flat beside them. */
const ground = (core, definition) =>
    sum(
        core
            .faces(definition)
            .filter((f) => isLevelAt(f, 0))
            .map(squareFeet),
    );
/** The parts of the floor inside a room of 12' by 10': the level faces at the ground that look up. */
const floors = (core) => core.faces().filter((f) => f.flat && isLevelAt(f, 0) && f.normal[2] > 0.5);
/** What counts of a definition: its solids, its volume in cubic feet, its problems, and the square feet at the ground. */
function facts(core, instance) {
    const { definitions, instances } = core.read(),
        id = instance ? instances.find((i) => i.id === instance).definition : 'root',
        { solids, volume, problems, loosePoints } = definitions.find((d) => d.id === id),
        round = (n) => Number(n.toFixed(2));
    return [solids, round(ft3(volume)), problems, loosePoints, round(ground(core, id))];
}
const volume = (core) => ft3(core.read().definitions.find((d) => d.id === 'root').volume);
const near = (actual, expected, what) =>
    assert.ok(Math.abs(actual - expected) < 1e-4, `${what}: ${actual}, not ${expected}`);
/** The ends of a floor are joined to what stands there: no line of a single face lies along another line. */
function assertJoined(core, what) {
    const faces = new Map(),
        distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])),
        isOn = (p, { start, middle, end, curve }) =>
            curve === 'line'
                ? distance(start, p) + distance(p, end) < distance(start, end) + 1e-7
                : [start, middle, end].some((at) => distance(at, p) < 1e-7),
        lines = core.edges();
    for (const id of core.faces().flatMap((f) => f.edges)) faces.set(id, (faces.get(id) ?? 0) + 1);
    const double = lines.filter(
        (e) =>
            faces.get(e.id) === 1
            && lines.some((o) => o !== e && o.curve === e.curve && [e.start, e.middle, e.end].every((p) => isOn(p, o))),
    );
    assert.deepEqual(
        double.map(({ start, end }) => [start, end].map((p) => p.map((v) => Number((v / FT).toFixed(3))))),
        [],
        `${what}: lines that lie along another one`,
    );
}

const CASES = /** @type {[string, (core: any) => Promise<void>, number[], number, number][]} */ ([
    // what stands there, the solid that joins it (from, to, height), the volume of both, and the square feet at the ground
    ['through a wall of a room, on its floor', (core) => room(core, 0, 0, 10, 10), [-2, 4, 3, 6, 2], 124, 104],
    ['against a wall inside a room', (core) => room(core, 0, 0, 10, 10), [1, 4, 3, 6, 2], 116, 100],
    ['across a whole room', (core) => room(core, 0, 0, 10, 10), [-2, 4, 12, 6, 2], 156, 108],
    ['through a wall, and higher than it', (core) => room(core, 0, 0, 10, 10), [-2, 4, 3, 6, 5], 152, 104],
    ['beside a house on one ground', houseOnGround, [10, 2, 18, 8, 7], 1136, 600],
]);
for (const [name, prepare, [x0, y0, x1, y1, height], expected, area] of CASES)
    test(`Explode and Union join a solid that stands ${name}`, async () => {
        const core = await createCore(),
            other = await boxGroup(core, x0, y0, x1, y1, height);
        await prepare(core);
        const before = core.save();
        await ok(core.run('explode', { instance: other }));
        assert.deepEqual(facts(core), [1, expected, 0, 0, area], 'Explode');
        assertJoined(core, 'Explode');
        const exploded = core.save();
        await ok(core.undo());
        assert.equal(core.save(), before, 'one step of undo');
        await ok(core.redo());
        assert.equal(core.save(), exploded, 'and one of redo');
        await ok(core.undo());

        const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
        await ok(core.run('boolean', { kind: 'unite', instance, other }));
        assert.deepEqual(facts(core, instance), [1, expected, 0, 0, area], 'Union');
    });

/** Push a drawn face up. */
async function up(core, faceId, height) {
    const face = core.faces().find((f) => f.id === faceId);
    await ok(core.run('push', { face: faceId, distance: height * FT * Math.sign(face.normal[2]) }));
}
/** Pull the face of an outline that stands in the plane y = 3 along y, by 2'. */
async function along(core, points) {
    await ok(core.run('line', { points: points.map(([x, z]) => ft(x, 3, z)), closed: true }));
    const [face] = core.faces();
    await ok(core.run('push', { face: face.id, distance: 2 * FT * Math.sign(face.normal[1]) }));
}
const outline = async (core, points) =>
    (await ok(core.run('line', { points: points.map(([x, y]) => ft(x, y, 0)), closed: true }))).faces?.[0]
    ?? core.faces()[0].id;
const SHAPES = /** @type {[string, (core: any) => Promise<void>, number, number][]} */ ([
    // a solid, the cubic feet that it adds to a room of 160, and the square feet of its floor of 80 on which it stands
    [
        'an L',
        async (c) =>
            up(
                c,
                await outline(c, [
                    [3, 3],
                    [7, 3],
                    [7, 5],
                    [5, 5],
                    [5, 7],
                    [3, 7],
                ]),
                2,
            ),
        24,
        12,
    ],
    [
        'a U',
        async (c) =>
            up(
                c,
                await outline(c, [
                    [3, 3],
                    [8, 3],
                    [8, 7],
                    [7, 7],
                    [7, 4],
                    [4, 4],
                    [4, 7],
                    [3, 7],
                ]),
                2,
            ),
        22,
        11,
    ],
    [
        'stairs',
        (c) =>
            along(c, [
                [3, 0],
                [6, 0],
                [6, 1],
                [5, 1],
                [5, 2],
                [4, 2],
                [4, 3],
                [3, 3],
            ]),
        12,
        6,
    ],
    [
        'a wedge',
        (c) =>
            along(c, [
                [3, 0],
                [7, 0],
                [3, 3],
            ]),
        12,
        8,
    ],
    [
        'a gate',
        (c) =>
            along(c, [
                [3, 0],
                [4, 0],
                [4, 2],
                [7, 2],
                [7, 0],
                [8, 0],
                [8, 3],
                [3, 3],
            ]),
        18,
        4,
    ],
    [
        'a cylinder',
        async (c) =>
            up(c, (await ok(c.run('circle', { center: ft(6, 5, 0), radius: 1.5 * FT, normal: UP }))).faces[0], 2),
        4.5 * Math.PI,
        2.25 * Math.PI,
    ],
    [
        'a tunnel',
        async (c) => {
            await line(c, [3, 3, 0], [6, 3, 0]);
            await ok(c.run('arc', { start: ft(6, 3, 0), end: ft(3, 3, 0), bulge: ft(4.5, 3, 1.5) }));
            const [face] = c.faces();
            await ok(c.run('push', { face: face.id, distance: 2 * FT * Math.sign(face.normal[1]) }));
        },
        2.25 * Math.PI,
        6,
    ],
    ['a box that fills a part of the floor', (c) => box(c, 1, 1, 6, 9, 2), 80, 40],
    ['a box larger than the room', (c) => box(c, -1, -1, 13, 11, 2), 256, 80],
    [
        'a box that goes through the floor',
        async (c) => {
            await box(c, 3, 3, 6, 6, 3);
            await ok(
                c.run('transform', {
                    entities: c.faces().map((f) => f.id),
                    instances: [],
                    matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -FT, 1],
                }),
            );
        },
        27,
        9,
    ],
]);
for (const [name, build, adds, covers] of SHAPES)
    test(`Explode joins ${name} to a room whose floor is divided, and to each part of that floor`, async () => {
        for (const cuts of [
            [],
            [
                [
                    [6, 1, 0],
                    [6, 9, 0],
                ],
                [
                    [1, 5, 0],
                    [11, 5, 0],
                ],
            ],
        ]) {
            const core = await createCore();
            await build(core);
            const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
            await room(core, 0, 0, 12, 10, 4);
            for (const cut of cuts) await line(core, ...cut);
            await ok(core.run('explode', { instance }));
            near(volume(core), 160 + adds, 'the volume');
            const [{ problems, loosePoints }] = core.read().definitions;
            assert.deepEqual([problems, loosePoints], [0, 0], 'problems and points that nobody sees');
            assertJoined(core, `${cuts.length} cuts`);
            if (name !== 'a cylinder') near(sum(floors(core).map(squareFeet)), 80 - covers, 'the floor');
        }
    });

const WAYS = {
    'pulled up from it': async (core, feet) => {
        await room(core, 0, 0, 12, 10, 4);
        const { faces } = await ok(core.run('rectangle', { corners: level(...feet) }));
        await up(core, faces[0], 2);
    },
    exploded: async (core, feet) => {
        const instance = await boxGroup(core, ...feet, 2);
        await room(core, 0, 0, 12, 10, 4);
        await ok(core.run('explode', { instance }));
    },
};
for (const [way, build] of Object.entries(WAYS))
    test(`lines from a solid to the walls divide the floor under it, when it was ${way}`, async () => {
        for (const [name, feet, solid, parts] of /** @type {const} */ ([
            ['in the middle', [4, 2, 6, 5], 12, 2],
            ['at a wall', [4, 1, 6, 5], 16, 3],
        ])) {
            const core = await createCore();
            await build(core, feet);
            near(volume(core), 160 + solid, name);
            assertJoined(core, name);
            assert.equal(floors(core).length, 1, name);
            // one goes on from the corner of the solid and one from the middle of a side
            await line(core, [6, 5, 0], [11, 5, 0]);
            await line(core, [4, 4, 0], [1, 4, 0]);
            assert.equal(floors(core).length, parts, `${name}: the parts of the floor`);
            const [front] = floors(core).sort((a, b) => a.outline[0][1] - b.outline[0][1]);
            const before = volume(core),
                area = squareFeet(front);
            await up(core, front.id, 0.5);
            near(volume(core), before + area / 2, `${name}: with one part 6" higher`);
            assert.equal(core.read().definitions[0].solids, 1, name);
        }
    });

test('a solid that goes through an upper floor is joined to that one and to the floor below', async () => {
    for (const [name, feet, height, adds] of /** @type {const} */ ([
        ['in the middle', [4, 3, 6, 6], 3, 18],
        ['at a wall', [1, 3, 4, 5], 3, 18],
        ['across the room, as high as the walls', [1, 3, 11, 6], 4, 120],
        ['up to the upper floor', [4, 3, 6, 6], 2, 12],
    ])) {
        const core = await createCore(),
            instance = await boxGroup(core, ...feet, height),
            covered = (feet[2] - feet[0]) * (feet[3] - feet[1]),
            isInside = (f) =>
                f.outline.every(([x, y]) => x > 0.9 * FT && x < 11.1 * FT && y > 0.9 * FT && y < 9.1 * FT);
        await room(core, 0, 0, 12, 10, 4);
        await ok(core.run('rectangle', { corners: level(1, 1, 11, 9, 2) }));
        await ok(core.run('explode', { instance }));
        near(volume(core), 160 + adds, name);
        assertJoined(core, name);
        near(sum(floors(core).map(squareFeet)), 80 - covered, `${name}: the floor`);
        const upper = core.faces().filter((f) => isLevelAt(f, 2) && isInside(f));
        // the top of a solid that ends at the upper floor lies there
        near(sum(upper.map(squareFeet)), height > 2 ? 80 - covered : 80, `${name}: the upper floor`);
    }
});

test('a solid a micrometer off a wall, which the kernel joins to the wall, is joined to the floor too', async () => {
    const core = await createCore(),
        instance = await boxGroup(core, 1 + 1e-6 / FT, 4, 3, 6, 2);
    await room(core, 0, 0, 10, 10);
    await ok(core.run('explode', { instance }));
    near(volume(core), 116, 'the volume');
    assertJoined(core, 'beside the wall');
});

test('a rectangle that is pulled up beside a box on a floor is joined to both', async () => {
    for (const [name, feet, height, solid] of /** @type {const} */ ([
        ['as wide as the box', [6, 4, 8, 6], 2, 8],
        ['narrower', [6, 4.5, 8, 5.5], 2, 4],
        ['wider', [6, 3, 8, 7], 2, 16],
        ['as high', [6, 4, 8, 6], 3, 12],
    ])) {
        const core = await createCore();
        await WAYS['pulled up from it'](core, [4, 4, 6, 6]);
        const [top] = core.faces().filter((f) => isLevelAt(f, 2));
        await ok(core.run('push', { face: top.id, distance: FT }));
        const { faces } = await ok(core.run('rectangle', { corners: level(...feet) }));
        await up(core, faces[0], height);
        near(volume(core), 172 + solid, name);
        assert.equal(core.read().definitions[0].solids, 2, `${name}: the walls, and the two boxes as one solid`);
        assertJoined(core, name);
        await line(core, [8, 5, 0], [11, 5, 0]);
        await line(core, [4, 5, 0], [1, 5, 0]);
        assert.equal(floors(core).length, 2, `${name}: the parts of the floor`);
    }
});

test('a line goes from an arc that was pulled up at a wall, and divides the floor', async () => {
    for (const height of [1, 2]) {
        const core = await createCore();
        await room(core, 0, 0, 12, 10, 4);
        await ok(core.run('arc', { start: ft(4, 1, 0), end: ft(8, 1, 0), bulge: ft(6, 1 + height, 0) }));
        const [niche] = floors(core).sort((a, b) => a.outline.length - b.outline.length);
        await up(core, niche.id, 2);
        assertJoined(core, `an arc ${height}' deep`);
        await line(core, [6, 1 + height, 0], [6, 9, 0]);
        assert.equal(floors(core).length, 2, `an arc ${height}' deep`);
    }
});

test('solids of one group that stand side by side at walls are exploded at once', async () => {
    const places = [
            [5, 1],
            [16, 1],
            [5, 17],
            [16, 17],
            [10, 8],
            [14, 8],
        ],
        core = await createCore();
    for (const [x, y] of places) await box(core, x, y, x + 1, y + 1, 6);
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
    await room(core, 0, 0, 23, 19, 8);
    const before = core.save(),
        steps = core.history().undo.length;
    await ok(core.run('explode', { instance }));
    near(volume(core), 640 + 36, 'the walls, and six columns');
    assert.equal(core.read().definitions[0].solids, 3, 'four are one solid with the walls');
    near(sum(floors(core).map(squareFeet)), 21 * 17 - 6, 'the floor');
    assertJoined(core, 'the columns');
    assert.equal(core.history().undo.length, steps + 1, 'no step is lost');
    await ok(core.undo());
    assert.equal(core.save(), before);
});

test('solids that are exploded one after another beside each other stand on one floor', async () => {
    const core = await createCore(),
        places = [
            [4, 2, 6, 5],
            [6, 3, 8, 7],
            [1, 1, 3, 3],
            [3, 7, 7, 9],
        ],
        groups = [];
    for (const place of places) groups.push(await boxGroup(core, ...place, 2));
    await room(core, 0, 0, 12, 10, 4);
    await line(core, [1, 6, 0], [11, 6, 0]);
    let stood = 0;
    for (const [i, instance] of groups.entries()) {
        const [x0, y0, x1, y1] = places[i];
        stood += (x1 - x0) * (y1 - y0);
        await ok(core.run('explode', { instance }));
        near(volume(core), 160 + 2 * stood, `solid ${i + 1}`);
        near(sum(floors(core).map(squareFeet)), 80 - stood, `the floor beside solid ${i + 1}`);
        assertJoined(core, `solid ${i + 1}`);
    }
});

test('a sheet that stands on a floor stays joined to the solid that is exploded through it', async () => {
    const core = await createCore(),
        instance = await boxGroup(core, 3, 2, 6, 5, 2);
    await room(core, 0, 0, 12, 10, 4);
    await ok(core.run('line', { points: [ft(3, 3, 0), ft(8, 3, 0), ft(8, 3, 3), ft(3, 3, 3)], closed: true }));
    await ok(core.run('explode', { instance }));
    near(volume(core), 178, 'the volume');
    assertJoined(core, 'the sheet');
    const sheet = core.faces().filter((f) => f.outline.every((p) => Math.abs(p[1] - 3 * FT) < 1e-6));
    assert.equal(sheet.length, 1);
});

test('Follow Me goes around the corner of a solid that stands on a flat face, and joins it', async () => {
    const core = await createCore();
    await box(core, 2, 1, 6, 3, 3);
    await ok(core.run('rectangle', { corners: level(-4, -4, 14, 12) }));
    await ok(core.run('line', { points: [ft(6, 1, 0), ft(6, 2, 0), ft(6, 2, 1), ft(6, 1, 1)], closed: true }));
    await line(core, [6, 1.5, 0], [9, 1.5, 0], [9, 5, 0]);
    const profile = core.faces().find((f) => f.normal[0] > 0.5 && f.outline.every((p) => p[2] < 1.01 * FT)),
        isPath = ({ start, end }) =>
            [start, end].every(
                ([x, y, z]) => z === 0 && x > 5.9 * FT && y > 1.4 * FT && (x > 8.9 * FT || y < 1.6 * FT),
            ),
        path = core.edges().filter(isPath);
    assert.equal(path.length, 2);
    await ok(core.run('followMe', { path: path.map((e) => e.id), profile: profile.id }));
    // 24 of the solid, and a foot by a foot along 3' and 3.5'
    near(volume(core), 30.5, 'the volume');
    assert.equal(core.read().definitions[0].solids, 1);
    assertJoined(core, 'Follow Me');
});

test('Union joins two rooms of which the floors overlap, and leaves one floor', async () => {
    const core = await createCore(),
        rooms = [];
    for (const x of [0, 6]) {
        await room(core, x, 0, x + 10, 10);
        rooms.push((await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }))).instance);
    }
    const [instance, other] = rooms;
    await ok(core.run('boolean', { kind: 'unite', instance, other }));
    // two rings of 36 square feet share 8, and both are 3' high
    assert.deepEqual(facts(core, instance), [1, 192, 0, 0, 160]);
});

test('a room in the place of another one brings only the lines and the floor that the other has not', async () => {
    const shown = [];
    for (const [cut, hasFloor] of [
        [false, true],
        [true, true],
        [false, false],
    ]) {
        const core = await createCore();
        await room(core, 0, 0, 12, 10);
        if (cut) await line(core, [6, 1, 0], [6, 9, 0]);
        const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
        await room(core, 0, 0, 12, 10);
        if (!hasFloor) await ok(core.run('erase', { entities: floors(core).map((f) => f.id) }));
        const before = core.save(),
            { ok: isDone, message } = await core.run('explode', { instance });
        if (!isDone) assert.equal(core.save(), before);
        assertJoined(core, `${cut} ${hasFloor}`);
        shown.push([isDone, message, floors(core).length, Math.round(volume(core))]);
    }
    assert.deepEqual(shown, [
        [false, 'Nothing changed: “Group” lies inside the model, so it adds nothing to it.', 1, 120],
        [true, '', 2, 120],
        [true, '', 1, 120],
    ]);
});

// Limitation: solid-in-a-corner-is-not-joined
test('Explode and Union refuse a solid in the corner between two that touch only along a line, and Push/Pull joins it', async () => {
    const grouped = async () => {
        const core = await createCore(),
            groups = [];
        for (const [x, y, height] of [
            [0, 0, 5],
            [10, 0, 10],
            [0, 10, 10],
            [20, 10, 10],
            [10, 10, 10],
        ]) {
            await box(core, x, y, x + 10, y + 10, height);
            const inGroups = core.faces().map((f) => f.id);
            groups.push((await ok(core.run('makeGroup', { faces: inGroups }))).instance);
        }
        return { core, groups, last: groups.at(-1) };
    };
    const advice =
        /^“Group 5” fills a corner between two solids that touch only along a line\. The kernel cannot join it there, so nothing was changed\.$/;

    const { core, groups, last } = await grouped();
    for (const instance of groups.slice(0, -1)) await ok(core.run('explode', { instance }));
    const before = core.save();
    assert.match((await core.run('explode', { instance: last })).message, advice);
    assert.equal(core.save(), before);

    const other = await grouped(),
        [instance, ...rest] = other.groups.slice(0, -1);
    for (const next of rest) await ok(other.core.run('boolean', { kind: 'unite', instance, other: next }));
    const united = other.core.save();
    assert.match(
        (await other.core.run('boolean', { kind: 'unite', instance, other: other.groups.at(-1) })).message,
        advice,
    );
    assert.equal(other.core.save(), united);

    // what the message leaves to do: the same solid, drawn there and pulled up
    await ok(core.run('erase', { entities: [], instances: [last] }));
    await box(core, 10, 10, 20, 20, 10);
    assert.deepEqual([core.read().definitions[0].solids, Math.round(volume(core))], [1, 4500]);
});

test('the floor and the exploded solid keep their paint when the floor is moved in again', async () => {
    const core = await createCore(),
        other = await boxGroup(core, -2, 4, 3, 6, 2);
    await ok(core.run('paint', { instances: [other], color: GREEN }));
    await room(core, 0, 0, 10, 10);
    const isFloor = (f) => f.outline.every(([x, , z]) => Math.abs(z) < 1e-6 && x > 0.9 * FT) && !f.holes.length;
    await ok(core.run('paint', { faces: [core.faces().find(isFloor).id], color: RED }));
    await ok(core.run('explode', { instance: other }));
    const painted = (color) => core.faces().filter((f) => f.color === color);
    assert.deepEqual(
        painted(RED).map((f) => Math.round(areaOf(f.outline) / FT ** 2)),
        [60],
        'the floor, without the 2 by 2 feet on which the box stands',
    );
    assert.ok(painted(GREEN).length >= 7, `${painted(GREEN).length} faces of the box are green`);
    assert.equal(painted(RED).length + painted(GREEN).length + painted(null).length, core.faces().length);
});

test('what was united beside a floor opens again as the same model', async () => {
    const core = await createCore(),
        other = await boxGroup(core, -2, 4, 3, 6, 2);
    await room(core, 0, 0, 10, 10);
    await ok(core.run('explode', { instance: other }));
    const again = await createCore();
    await ok(again.open(core.save()));
    assert.deepEqual(model(again), model(core));
});
