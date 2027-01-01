// What would be wrong is refused or flagged (D001-10): Follow Me, a push beside a flat face, and work in a stretched group.
// The cases are those of the findings BUG-3, BUG-16, KA-1, BUG-9 and BUG-6.
import assert from 'node:assert/strict';
import test from 'node:test';
import { K } from '../../vendor.js';
import { box, boxGroup, FT, faceToward, ft, ft3, level, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

// ── Follow Me ──
// A path is a list of x and y, and a profile a list of points by how far they are to the right of the path, and up.

const TURNED = /^Follow Me would turn or move this profile/,
    CORNER = /^Follow Me would get a corner of this path wrong/,
    SLANTED = /^The profile is not square to the path/;

const inside = (outline, x, y) => {
    let within = false;
    outline.forEach(([a, b], i) => {
        const [c, d] = outline.at(i - 1);
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) within = !within;
    });
    return within;
};
/** The area of a profile, and how far its centroid is to the right of the path. */
function sizeOf(profile) {
    let twice = 0,
        moment = 0;
    profile.forEach(([c, d], i) => {
        const [a, b] = profile.at(i - 1),
            part = a * d - c * b;
        twice += part;
        moment += (a + c) * part;
    });
    return { area: Math.abs(twice / 2), side: moment / (3 * twice) };
}
/** The runs of a path: where each starts, its direction and its length. */
const runsOf = (path, closed) =>
    path.slice(0, closed ? undefined : -1).map((from, i) => {
        const to = path[(i + 1) % path.length],
            length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        return { from, length, along: [(to[0] - from[0]) / length, (to[1] - from[1]) / length] };
    });
const at = ({ from, along: [x, y] }, far, side, up) => [from[0] + far * x + side * y, from[1] + far * y - side * x, up];
/** The length of a path with right angles, moved to the right by `side`: a turn to the right makes it shorter by twice that. */
function lengthBeside(runs, closed, side) {
    return runs.reduce((sum, { length, along: [x, y] }, i) => {
        const [u, v] = i || closed ? runs.at(i - 1).along : [x, y];
        return sum + length + 2 * side * (u * y - v * x);
    }, 0);
}

/**
 * Draws a path and a profile in feet, `far` along its first run, and runs Follow Me. Answers with its message when it
 * refuses, 'right' when the solid is right, and otherwise with what is wrong. The judge shares no code with the checks of
 * the application: it compares a section half-way along every run with the profile, and the volume.
 */
async function follow(path, profile, { closed = false, far = 0 } = {}) {
    const core = await createCore(),
        runs = runsOf(path, closed);
    await ok(core.run('line', { points: path.map(([x, y]) => ft(x, y, 0)), closed }));
    await ok(core.run('line', { points: profile.map((p) => ft(...at(runs[0], far, p[0], p[1]))), closed: true }));
    // drawing the profile can split the path, and turn a face over
    const face = core.faces().find((f) => Math.abs(f.normal[2]) < 0.5),
        floor = core.faces().find((f) => f !== face && f.id !== face.id),
        edges = floor?.edges ?? core.edges().flatMap(({ id }) => (face.edges.includes(id) ? [] : [id]));
    const before = core.save(),
        r = await core.run('followMe', { path: edges, profile: face.id });
    if (!r.ok) {
        assert.equal(core.save(), before, 'a refusal leaves everything as it was');
        return r.message;
    }
    const { area, side } = sizeOf(profile),
        volume = ft3(volumeOf(core, r.value.instance)) / (area * lengthBeside(runs, closed, side));
    if (Math.abs(volume - 1) > 1e-6) return `the volume is ${volume} of what it should be`;
    const loaded = K.loadModel(JSON.parse(core.save()).defs[0].mesh, { tolerances: 'keep' });
    if (!loaded.ok) throw new Error('the solid cannot be read again');
    const q = K.query(loaded.model),
        [low, high] = [Math.min, Math.max].map((f) => [0, 1].map((k) => f(...profile.map((p) => p[k]))));
    const wrong = (cell, run) => {
        const side = low[0] + (((cell % 10) - 1.57) / 7) * (high[0] - low[0]),
            up = low[1] + ((Math.floor(cell / 10) - 1.43) / 7) * (high[1] - low[1]);
        const [x, y, z] = ft(...at(run, run.length / 2, side, up));
        return (q.classifyPointInBody([x, y, z]) === 'in') !== inside(profile, side, up);
    };
    return runs.some((run) => GRID.some((cell) => wrong(cell, run))) ? 'a section is not the profile' : 'right';
}
const GRID = Array.from({ length: 100 }, (_, i) => i); // ten points across and ten up, seven of them within the profile
/** How many of the cases came out how, by the start of the answer. */
async function tally(cases) {
    const count = {};
    for (const [path, profile, options] of cases) {
        const answer = await follow(path, profile, options),
            key = [TURNED, CORNER, SLANTED].find((m) => m.test(answer))?.source ?? answer;
        count[key] = (count[key] ?? 0) + 1;
    }
    return count;
}

const SQUARE = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
    ],
    BESIDE = (profile, side) => profile.map(([x, y]) => [x + side, y]);
/** The same outline drawn from each of its corners, both ways round. */
const everyStart = (profile) =>
    profile.flatMap((_, i) => {
        const turned = [...profile.slice(i), ...profile.slice(0, i)];
        return [turned, [...turned].reverse()];
    });

/** The profiles of KA-1, x and up, and its paths. Each is drawn on the path and 6' beside it. */
const KA1 = {
    rectangle: [
        [-0.25, 0],
        [0.25, 0],
        [0.25, 1],
        [-0.25, 1],
    ],
    trapezoid: [
        [0, 0],
        [4, 0],
        [4, 1],
        [0, 3],
    ],
    L: [
        [0, 0],
        [4, 0],
        [4, 2],
        [2, 2],
        [2, 3],
        [0, 3],
    ],
    square: SQUARE,
};
const KA1_PATHS = [
    [
        [0, 0],
        [0, 20],
    ],
    [
        [0, 0],
        [0, 20],
        [20, 20],
    ],
    [
        [0, 0],
        [0, -20],
        [20, -20],
    ],
];
const casesOf = (profile) =>
    KA1_PATHS.flatMap((path) =>
        [0, -6].flatMap((x) =>
            everyStart(BESIDE(profile, x)).map((outline) => [
                path,
                outline.map(([a, up]) => [Math.sign(path[1][1]) * a, up]),
            ]),
        ),
    );

// Limitation: follow-me-refuses-most-profiles
test('Follow Me turns, mirrors or moves no profile: the 216 cases of KA-1', async () => {
    const { square, ...others } = KA1;
    assert.deepEqual(await tally(casesOf(square)), { right: 48 });
    // ten of the thirty pass through the path in the middle of an edge: they came out moved while the mean counted that point
    assert.deepEqual(await tally(Object.values(others).flatMap(casesOf)), { right: 30, [TURNED.source]: 138 });
});

test('Follow Me spoils no corner of a closed path: the 210 outlines of BUG-3', async () => {
    const cases = [];
    for (let a = 8; a <= 16; a += 2)
        for (let b = 6; b <= 12; b += 2)
            for (let c = 4; c < a - 2; c += 2)
                for (let d = 2; d < b - 1; d += 2)
                    cases.push([
                        [
                            [0, 0],
                            [a, 0],
                            [a, b],
                            [c, b],
                            [c, d],
                            [0, d],
                        ],
                        SQUARE.map(([x, y]) => [x, -y]),
                        { closed: true, far: 2 },
                    ]);
    const { right, [TURNED.source]: turned, [CORNER.source]: corner, ...refused } = await tally(cases);
    // the kernel itself refuses the last six
    assert.deepEqual([right, turned + corner, Object.values(refused)], [124, 80, [6]]);
});

const ROOM = [
        [0, 0],
        [12, 0],
        [12, 8],
        [0, 8],
    ],
    BEND = [
        [0, 0],
        [20, 0],
        [20, 10],
    ];

test('Follow Me turns no half of a solid that it makes in two halves', async () => {
    // turned about its diagonal, an angle with equal legs has the same volume, and the same place in the other half
    const angle = [
        [0, 0],
        [0.5, 0],
        [0.5, 0.25],
        [0.25, 0.25],
        [0.25, 0.5],
        [0, 0.5],
    ];
    for (const [path, options] of /** @type {[number[][], object][]} */ ([
        [ROOM, { closed: true, far: 6 }],
        [BEND, { far: 8 }],
    ]))
        assert.deepEqual(await tally(everyStart(angle).map((outline) => [path, outline, options])), {
            [TURNED.source]: 12,
        });
});

test('Follow Me keeps a right solid whose profile was drawn near a corner', async () => {
    const closed = true,
        within = (size) => SQUARE.map(([x, y]) => [-x * size, y * size]),
        // an L, whose first run starts at the inner corner
        plan = [
            [6, 4],
            [6, 8],
            [12, 8],
            [12, 0],
            [0, 0],
            [0, 4],
        ];
    for (const size of [1, 0.5])
        for (const share of [0.5, 0.75, 0.95])
            assert.equal(
                await follow(ROOM, within(size), { closed, far: share * size }),
                'right',
                `${size}', ${share}`,
            );
    assert.equal(await follow(plan, within(0.5), { closed, far: 0.4 }), 'right', 'beside an inner corner');
    // past the end of its run, where the run beside it goes on
    assert.equal(await follow(ROOM, SQUARE, { closed, far: -0.5 }), 'right');
    // and where there is nothing: the solid would not be where the profile is
    assert.match(await follow(ROOM, SQUARE, { closed, far: -3 }), TURNED);
    assert.match(await follow(BEND, SQUARE, { far: -0.5 }), TURNED);
});

test('a slanted profile is refused, and says how to draw it: BUG-16', async () => {
    for (const degrees of [45, 2]) {
        const core = await createCore(),
            slant = Math.tan((degrees * Math.PI) / 180);
        const [roof] = (await ok(core.run('rectangle', { corners: level(0, 0, 12, 8) }))).faces;
        const points = [ft(6, 0, 0), ft(6, 0, -1), ft(6 + slant, -1, -1), ft(6 + slant, -1, 0)];
        const [profile] = (await ok(core.run('line', { points, closed: true }))).faces;
        const path = core.faces().find((f) => f.id === roof).edges;
        assert.match((await core.run('followMe', { path, profile })).message, SLANTED, `${degrees}°`);
    }
});

test('Follow Me keeps or refuses what the 426 cases do not hold', async () => {
    const channel = [
            [0, 0],
            [2, 0],
            [2, 0.5],
            [0.5, 0.5],
            [0.5, 2.5],
            [2, 2.5],
            [2, 3],
            [0, 3],
        ],
        groovedBoard = [
            [0, 0],
            [1, 0],
            [1, 0.2],
            [1.2, 0.2],
            [1.2, 0],
            [4, 0],
            [4, 1],
            [0, 1],
        ];
    for (const profile of [channel, groovedBoard]) {
        // on a straight path, the mirror image has the same volume, and holds the corners of the profile on its end
        const count = await tally(
            everyStart(BESIDE(profile, 6)).map((outline) => [
                [
                    [0, 0],
                    [0, 20],
                ],
                outline,
            ]),
        );
        assert.deepEqual(Object.keys(count).sort(), [TURNED.source, 'right']);
    }
    // a 6" fascia on a gable: what is missing at the apex is less than a thousandth of the volume
    const gable = [
        [0, 0],
        [24, 0],
        [24, 16],
        [12, 24],
        [0, 16],
    ];
    assert.match(
        await follow(
            gable,
            BESIDE(SQUARE, 0).map(([x, y]) => [x / 2, -y / 2]),
            { closed: true, far: 12 },
        ),
        CORNER,
    );
    // next to a bend of an open path
    for (const far of [9.5, 9.75])
        assert.notEqual(
            await follow(
                [
                    [0, 0],
                    [10, 0],
                    [10, 8],
                ],
                SQUARE.map(([x, y]) => [x - 0.5, y - 0.5]),
                { far },
            ),
            'right',
        );
});

test('Follow Me refuses a round profile that it would move aside', async () => {
    const core = await createCore();
    await ok(core.run('line', { points: [ft(0, 0, 0), ft(0, 20, 0)] }));
    const path = core.edges().map((e) => e.id);
    const { faces } = await ok(core.run('circle', { center: ft(3, 0, 0), radius: FT, normal: [0, 1, 0] }));
    assert.match((await core.run('followMe', { path, profile: faces[0] })).message, TURNED);
});

test('Follow Me refuses what the kernel cannot measure', async () => {
    for (const blind of [{ massProperties: () => null }, { classifyPointInBody: () => 'unknown' }]) {
        let blinded = false;
        const query = (model) => {
            const q = K.query(model);
            if (blinded) Object.assign(q, blind);
            return q;
        };
        const core = await createCore({ kernel: { ...K, query } });
        await ok(core.run('line', { points: [ft(0, 0, 0), ft(0, 20, 0)] }));
        const path = core.edges().map((e) => e.id);
        const { faces } = await ok(
            core.run('line', { points: [ft(0, 0, 0), ft(1, 0, 0), ft(1, 0, 1), ft(0, 0, 1)], closed: true }),
        );
        blinded = true;
        const { message } = await core.run('followMe', { path, profile: faces[0] });
        blinded = false;
        assert.match(message, /^Follow Me would/);
        assert.deepEqual(core.read().instances, []);
        await ok(core.run('followMe', { path, profile: faces[0] }));
    }
});

// ── A push that leaves an open shape ──

test('a push goes on without a warning when the kernel cannot say whether the shape is closed', async () => {
    const query = (model) => Object.assign(K.query(model), { bodyOf: () => null });
    const core = await createCore({ kernel: { ...K, query } });
    const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 8, 6) }))).faces;
    const { ok: done, message } = await core.run('push', { face, distance: FT });
    assert.deepEqual([done, message], [true, '']);
});

const JOINED =
        'The faces beside it stayed joined to it, so this is not a closed solid. Undo, make this face a group with G, then push it inside the group.',
    LOOSE = 'A loose line keeps this from being a closed solid. Erase the line.';
const shape = (core, id = 'root') => {
    const { closed, volume } = core.read().definitions.find((d) => d.id === id);
    return { closed, volume: Number(ft3(volume ?? 0).toFixed(2)) };
};
/** A 10' square divided by a line. */
async function dividedSquare() {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 10, 10) }));
    await ok(core.run('line', { points: [ft(5, 0, 0), ft(5, 10, 0)] }));
    return core;
}
/** Walls half a foot thick around a floor of 20' by 14' that a line divides. */
async function dividedFloor() {
    const core = await createCore();
    const [floor] = (await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }))).faces;
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    await ok(core.run('line', { points: [ft(10, 0.5, 0), ft(10, 13.5, 0)] }));
    return core;
}

/**
 * An upright face of 5' high along the right side of what was drawn. With it the shape no longer lies in one plane, so
 * a push does not move the faces beside it out of the way (ADR-0020).
 */
async function withWall(core, x, depth) {
    await ok(core.run('rectangle', { corners: [ft(x, 0, 0), ft(x, depth, 0), ft(x, depth, 5), ft(x, 0, 5)] }));
    return core;
}

// Limitation: push-beside-a-flat-face
test('a push beside a flat face of a shape with a wall warns, and what the warning says gives the solid: BUG-9', async () => {
    for (const [make, height, volume] of /** @type {[() => Promise<any>, number, number][]} */ ([
        [async () => withWall(await dividedSquare(), 10, 10), 3, 150],
        [async () => withWall(await dividedFloor(), 20, 14), 9, 297],
    ])) {
        const core = await make(),
            face = core.faces().sort((a, b) => b.holes.length - a.holes.length)[0].id;
        const pushed = await core.run('push', { face, distance: height * FT });
        assert.deepEqual([pushed.ok, pushed.message], [true, JOINED]);
        assert.deepEqual(shape(core), { closed: [false], volume: 0 });
        // another height is another push from the flat face
        assert.equal((await core.run('push', { face, distance: 2 * FT, correct: true })).message, JOINED);
        // the shape is open now, as the user knows
        assert.equal((await core.run('push', { face, distance: FT })).message, '');

        await ok(core.undo());
        await ok(core.undo());
        const { instance } = await ok(core.run('makeGroup', { faces: [face] })),
            id = core.read().instances.find((i) => i.id === instance).definition;
        const [alone] = core.faces(id).sort((a, b) => b.holes.length - a.holes.length);
        const again = await core.run('push', { face: alone.id, distance: height * FT, inside: instance });
        assert.doesNotMatch(again.message, /not a closed solid/);
        assert.deepEqual(shape(core, id), { closed: [true], volume });
    }
});

test('each room of a divided floor with a wall warns, whatever was pushed before it', async () => {
    for (const order of [
        [0, 10, 20],
        [0, 20, 10],
    ]) {
        const core = await createCore();
        await ok(core.run('rectangle', { corners: level(0, 0, 40, 10) }));
        for (const x of [10, 20, 30]) await ok(core.run('line', { points: [ft(x, 0, 0), ft(x, 10, 0)] }));
        await withWall(core, 40, 10);
        for (const x of order) {
            const within = ([at]) => at > (x - 0.1) * FT && at < (x + 10.1) * FT;
            const room = core.faces().find((f) => Math.abs(f.normal[2]) > 0.9 && f.outline.every(within));
            const pushed = await core.run('push', { face: room.id, distance: 3 * FT * Math.sign(room.normal[2]) });
            assert.deepEqual([pushed.ok, pushed.message], [true, JOINED], `the room at ${x}'`);
        }
        assert.deepEqual(shape(core).closed, [false]);
    }
});

test('inside a group, where no group can be made, the warning names another way out', async () => {
    const core = await withWall(await dividedSquare(), 10, 10);
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) })),
        { definition } = core.read().instances[0];
    const face = core.faces(definition).find((f) => f.outline.every(([x]) => x < 5.1 * FT)),
        others = core.faces(definition).filter((f) => f.id !== face.id);
    const push = () => core.run('push', { face: face.id, distance: 3 * FT, inside: instance });
    assert.match((await push()).message, /Undo, erase the faces and lines beside it, then push it again\.$/);
    await ok(core.undo());
    const lines = core.edges(definition).filter((e) => !face.edges.includes(e.id));
    await ok(
        core.run('erase', { entities: [...others.map((f) => f.id), ...lines.map((e) => e.id)], inside: instance }),
    );
    assert.equal((await push()).message, '');
    assert.deepEqual(shape(core, definition), { closed: [true], volume: 150 });
});

test('a push that a loose line keeps open says so, and the solid closes without the line', async () => {
    const core = await createCore();
    const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 8, 6) }))).faces;
    await ok(core.run('line', { points: [ft(8, 6, 0), ft(12, 6, 0)] }));
    assert.equal((await core.run('push', { face, distance: 5 * FT })).message, LOOSE);
    await ok(core.run('erase', { entities: core.edges().flatMap((e) => (e.wire ? [e.id] : [])) }));
    assert.deepEqual(shape(core), { closed: [true], volume: 240 });
});

test('a push gives no warning when it makes a solid, or when the shape was open before', async () => {
    const silent = async (core, face, distance = FT) => {
        const r = await core.run('push', { face: face.id, distance });
        assert.deepEqual([r.ok, r.message], [true, '']);
    };
    const alone = await createCore();
    await ok(alone.run('rectangle', { corners: level(0, 0, 8, 6) }));
    await silent(alone, alone.faces()[0]);
    assert.deepEqual(shape(alone).closed, [true]);
    await silent(alone, faceToward(alone, UP));

    const tray = await createCore();
    await box(tray, 0, 0, 8, 6, 4);
    await ok(tray.run('erase', { entities: [faceToward(tray, UP).id] }));
    await silent(tray, faceToward(tray, [1, 0, 0]));

    const sheets = await createCore();
    await ok(sheets.run('rectangle', { corners: level(0, 0, 8, 6) }));
    await ok(sheets.run('rectangle', { corners: [ft(8, 0, 0), ft(8, 6, 0), ft(8, 6, 5), ft(8, 0, 5)] }));
    await silent(sheets, sheets.faces()[0]);

    const withLine = await createCore();
    await box(withLine, 0, 0, 8, 6, 4);
    await ok(withLine.run('line', { points: [ft(8, 6, 4), ft(12, 6, 4)] }));
    await silent(withLine, faceToward(withLine, UP));
});

test('a floor moved out of an open shape is not said to close it', async () => {
    const core = await dividedFloor();
    await ok(core.run('rectangle', { corners: level(20, 0, 30, 14) }));
    await withWall(core, 0, 14);
    const second = core.faces().find((f) => f.outline.every((p) => p[0] > 19.9 * FT));
    await ok(core.run('inset', { face: second.id, distance: FT }));
    const ring = core.faces().find((f) => f.holes.length && f.outline.every((p) => p[0] > 19.9 * FT));
    const { message } = await core.run('push', { face: ring.id, distance: 9 * FT });
    assert.equal(message, `The face inside the ring was moved into its own group, “Floor”. ${JOINED}`);
});

// ── A stretched group ──

const scaled = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
/** A 4' box in a group that has its back raised by 3', stretched to three times its depth. */
async function stretchedRoof(matrix = scaled(1, 3, 1)) {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const back = core.edges().filter((e) => [e.start, e.end].every((p) => p[2] > 3.9 * FT && p[1] > 3.9 * FT));
    await ok(
        core.run('transform', {
            entities: back.map((e) => e.id),
            matrix: [...scaled(1, 1, 1).slice(0, 14), 3 * FT, 1],
        }),
    );
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }));
    await ok(core.run('transform', { instances: [instance], matrix }));
    const { definition } = core.read().instances[0],
        face = (direction) => faceToward(core, direction, definition).id,
        slope = core.faces(definition).find((f) => f.normal[2] > 0.1 && f.normal[2] < 0.9).id;
    return { core, instance, definition, face, slope };
}
const run = async (core, name, args) => {
    const r = await core.run(name, args);
    if (r.ok) await ok(core.undo());
    return [r.ok, r.message];
};

test('in a stretched group, a circle and an arc are refused: BUG-6', async () => {
    const { core, instance } = await stretchedRoof();
    const circle = { center: ft(2, 6, 0), radius: FT, normal: UP },
        arc = { start: ft(0, 0, 0), end: ft(2, 0, 0), bulge: ft(1, 0, 1) };
    const [drawn, message] = await run(core, 'circle', { ...circle, inside: instance });
    assert.equal(drawn, false);
    assert.match(message, /^This group is stretched, so a circle in it would become an ellipse\. Leave the group/);
    assert.match((await run(core, 'arc', { ...arc, inside: instance }))[1], /^This group is stretched, so an arc/);
    assert.deepEqual(await run(core, 'circle', circle), [true, '']);
    assert.deepEqual(await run(core, 'arc', arc), [true, '']);
});

// Limitation: stretched-group-shows-no-sizes
test('in a stretched group, a size that comes out otherwise is flagged, and one that is right is not: BUG-6', async () => {
    const { core, instance, face, slope } = await stretchedRoof(),
        inside = instance,
        distance = FT / 2;
    assert.deepEqual(await run(core, 'push', { face: face([1, 0, 0]), distance, inside }), [true, '']);
    assert.match((await run(core, 'push', { face: slope, distance, inside }))[1], /so the face moved at a slant/);
    assert.match(
        (await run(core, 'inset', { face: slope, distance, inside }))[1],
        /offset is not the same on every side/,
    );
    // its front stretches neither way, and its side stretches one way
    assert.deepEqual(await run(core, 'inset', { face: face([0, -1, 0]), distance, inside }), [true, '']);
    assert.match((await run(core, 'inset', { face: face([1, 0, 0]), distance, inside }))[1], /offset is not the same/);
});

test('in a stretched group, a rectangle beside its sloped face is flagged, and Line divides the face: BUG-6', async () => {
    const { core, instance, definition, slope } = await stretchedRoof();
    // the slope rises 3' over 12'; the rectangle is drawn square to the normal that the page computes, which is off
    const on = [ft(1, 4, 5), ft(3, 4, 5), ft(3, 8, 6), ft(1, 8, 6)],
        off = [ft(1, 4, 5), ft(3, 4, 5), ft(3, 6, 7), ft(1, 6, 7)];
    assert.match(
        (await run(core, 'rectangle', { corners: off, face: slope, inside: instance }))[1],
        /draw it with Line\.$/,
    );
    assert.deepEqual(await run(core, 'rectangle', { corners: on, face: slope, inside: instance }), [true, '']);
    await ok(core.run('line', { points: on, closed: true, inside: instance }));
    assert.ok(core.faces(definition).find((f) => f.id === slope).holes.length, 'the face is divided');
});

test('in a stretched group, Follow Me says that the profile can change its size', async () => {
    const core = await createCore();
    await ok(core.run('line', { points: [ft(0, 0, 0), ft(0, 20, 0), ft(20, 20, 0)] }));
    const edges = core.edges().map((e) => e.id);
    await ok(core.run('line', { points: [ft(0, 0, 0), ft(1, 0, 0), ft(1, 0, 1), ft(0, 0, 1)], closed: true }));
    const { instance } = await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id), edges }));
    await ok(core.run('transform', { instances: [instance], matrix: scaled(2, 1, 1) }));
    const { definition } = core.read().instances[0],
        [profile] = core.faces(definition),
        path = core.edges(definition).flatMap((e) => (profile.edges.includes(e.id) ? [] : [e.id]));
    const r = await core.run('followMe', { path, profile: profile.id, inside: instance });
    assert.match(r.message, /^This group is stretched, so the profile can change its size at a corner/);
});

test('a group that was moved, turned, mirrored or scaled evenly is not stretched, and a skewed one is', async () => {
    const turned = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 3, 4, 5, 1];
    const half = Math.SQRT1_2,
        // turned by 45°, then stretched along the red axis: the axes of the group are as long, but not at right angles
        skewed = [2 * half, half, 0, 0, -2 * half, half, 0, 0, 0, 0, Math.sqrt(2.5), 0, 0, 0, 0, 1];
    const circle = { center: ft(2, 2, 0), radius: FT, normal: UP };
    for (const [matrix, drawn] of /** @type {[number[], boolean][]} */ ([
        [turned, true],
        [scaled(-1, 1, 1), true],
        [scaled(2.5, 2.5, 2.5), true],
        [scaled(1, 1, 1.01), false],
        [skewed, false],
    ])) {
        const core = await createCore(),
            inside = await boxGroup(core, 0, 0, 4, 4, 4);
        await ok(core.run('transform', { instances: [inside], matrix }));
        assert.equal((await run(core, 'circle', { ...circle, inside }))[0], drawn, String(matrix));
    }
});
