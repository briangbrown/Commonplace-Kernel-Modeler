// Follow Me keeps a profile as it was drawn (D015-1). What would be wrong is refused or flagged (D001-10): Follow Me, a push
// beside a flat face, and work in a stretched group.
// The cases are those of the findings BUG-3, BUG-16, KA-1, BUG-9 and BUG-6, and of the table in D015.
import assert from 'node:assert/strict';
import test from 'node:test';
import { K, THREE } from '../../src/packages.ts';
import { box, boxGroup, FT, faceToward, ft, ft3, level, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

// ── Follow Me ──
// A path is a list of x and y, and a profile a list of points by how far they are to the right of the path, and up.

const TURNED = /^Follow Me would turn or move this profile/,
    CORNER = /^Follow Me would get a corner of this path wrong/,
    TIGHT = /^The profile does not fit around this path/,
    STRAIGHT = /^Follow Me cannot go round this path, because one of its corners is almost straight/,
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
/** By how much a corner lengthens each of its two runs, for a path a foot to the right: the tangent of half the turn. */
const atCorner = ({ along: [u, v] }, { along: [x, y] }) => (u * y - v * x) / (1 + u * x + v * y);
/** Where the run number `i` of a path moved to the right by `side` starts and ends, measured along the run as it was drawn. */
function spanBeside(runs, closed, side, i) {
    const first = !closed && i === 0,
        last = !closed && i === runs.length - 1;
    return [
        first ? 0 : -side * atCorner(runs.at(i - 1), runs[i]),
        runs[i].length + (last ? 0 : side * atCorner(runs[i], runs[(i + 1) % runs.length])),
    ];
}
/** The length of a path moved to the right by `side`. */
const lengthBeside = (runs, closed, side) =>
    runs.reduce((sum, _, i) => {
        const [start, end] = spanBeside(runs, closed, side, i);
        return sum + end - start;
    }, 0);

/** Where the plane of the path lies in space: a point that was drawn level, moved there. */
const level3 = (p) => p,
    upright = ([x, y, z]) => [x, -z, y],
    side = ([x, y, z]) => [z, y, -x],
    tilted = (p) => new THREE.Vector3(...p).applyAxisAngle(new THREE.Vector3(1, 2, 3).normalize(), 1).toArray();

/**
 * Draws a path and a profile in feet, `far` along its first run or run number `on`, and runs Follow Me. Answers with its message when it
 * refuses, 'right' when the solid is right, and otherwise with what is wrong. The judge shares no code with the checks of
 * the application: it compares the solid with the profile half-way along every run, and the volume.
 */
async function follow(path, profile, { closed = false, far = 0, on = 0, pose = level3, kernel = K } = {}) {
    const core = await createCore({ kernel }),
        runs = runsOf(path, closed),
        up = ft(...pose([0, 0, 1])).map((v) => v / FT),
        placed = (...p) => ft(...pose(at(...p)));
    await ok(core.run('line', { points: path.map(([x, y]) => ft(...pose([x, y, 0]))), closed }));
    await ok(core.run('line', { points: profile.map((p) => placed(runs[on], far, p[0], p[1])), closed: true }));
    // drawing the profile can split the path, and turn a face over
    const face = core.faces().find((f) => Math.abs(f.normal.reduce((sum, v, i) => sum + v * up[i], 0)) < 0.5),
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
        const [start, end] = spanBeside(runs, closed, side, runs.indexOf(run));
        if (start >= end) return inside(profile, side, up); // so far beside the path, the corners leave nothing of this run
        const [x, y, z] = placed(run, (start + end) / 2, side, up);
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
            key = [TURNED, CORNER, SLANTED, TIGHT].find((m) => m.test(answer))?.source ?? answer;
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
    assert.deepEqual(await tally(Object.values(KA1).flatMap(casesOf)), { right: 216 });
});

/** The 210 outlines of BUG-3. Each hangs its profile under its first edge. */
const BUG3 = [];
for (let a = 8; a <= 16; a += 2)
    for (let b = 6; b <= 12; b += 2)
        for (let c = 4; c < a - 2; c += 2)
            for (let d = 2; d < b - 1; d += 2)
                BUG3.push([
                    [0, 0],
                    [a, 0],
                    [a, b],
                    [c, b],
                    [c, d],
                    [0, d],
                ]);
const under = (profile, size = 1) => profile.map(([x, y]) => [x * size, -y * size]);

test('Follow Me spoils no corner of a closed path: the 210 outlines of BUG-3', async () => {
    const cases = BUG3.map((path) => [path, under(SQUARE), { closed: true, far: 2 }]);
    assert.deepEqual(await tally(cases), { right: 210 });
});

/** Two moldings a foot wide and high, which no turn and no mirror leaves as they are. */
const ANGLE = [
        [0, 0],
        [1, 0],
        [1, 0.4],
        [0.5, 0.4],
        [0.5, 1],
        [0, 1],
    ],
    WEDGE = [
        [0, 0],
        [1, 0],
        [0.7, 0.6],
        [0, 1],
    ];
/** One of the ways to draw one of the moldings, another for each number. */
const molding = (k) => {
    const ways = everyStart(k % 2 ? WEDGE : ANGLE);
    return ways[(k >> 1) % ways.length];
};

test('Follow Me takes a molding around every thirtieth outline of BUG-3', async () => {
    const cases = BUG3.filter((_, i) => i % 30 === 0).map((path, k) => [
        path,
        under(molding(k), k % 3 ? 1 : 0.5),
        { closed: true, far: 2 },
    ]);
    assert.deepEqual(await tally(cases), { right: 7 });
});

test('Follow Me keeps a molding on a path that stands up or leans', async () => {
    const turn = Math.PI / 9,
        rolled = (profile) =>
            profile.map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]),
        zigzag = [
            [0, 0],
            [0, 20],
            [20, 40],
            [20, 60],
        ];
    let k = 0;
    const cases = [level3, upright, side, tilted].flatMap((pose) =>
        [...KA1_PATHS, zigzag].map((path) => {
            k += 1;
            const profile = k % 3 ? rolled(molding(k)) : molding(k);
            return [path, BESIDE(profile, k % 2 ? 0 : -6), { pose, far: k % 4 < 2 ? 0 : 10 }];
        }),
    );
    assert.deepEqual(await tally(cases), { right: 16 });
});

test('Follow Me takes a molding around a gable, a triangle and a hexagon, and refuses a notch too narrow for it', async () => {
    const [x, y] = [6 * Math.cos(Math.PI / 3), 6 * Math.sin(Math.PI / 3)];
    const outlines = {
        gable: [
            [0, 0],
            [12, 0],
            [12, 8],
            [6, 12],
            [0, 8],
        ],
        triangle: [
            [0, 0],
            [12, 0],
            [6, 9],
        ],
        hexagon: [
            [-x, -y],
            [x, -y],
            [6, 0],
            [x, y],
            [-x, y],
            [-6, 0],
        ],
        notch: [
            [0, 0],
            [12, 0],
            [12, 8],
            [7, 8],
            [7, 5],
            [5, 5],
            [5, 8],
            [0, 8],
        ],
    };
    /** An outline with its molding outside or inside. Each case takes the next molding and the next pose. */
    let k = 0;
    const around = (path, side) => {
        const pose = [level3, upright, tilted][k % 3],
            profile = molding(k).map(([x, y]) => [x * side, y]);
        k += 1;
        return [path, profile, { closed: true, far: (path[1][0] - path[0][0]) * (k % 2 ? 0.5 : 0.1), pose }];
    };
    const { notch, ...others } = outlines;
    const cases = [
        ...Object.values(others).map((path) => around(path, 1)),
        ...Object.values(outlines).map((path) => around(path, -1)),
    ];
    assert.deepEqual(await tally(cases), { right: 7 });
    // outside, the notch is two feet wide, and the molding takes one on either side
    assert.deepEqual(await tally([around(notch, 1)]), { [TIGHT.source]: 1 });
});

test('Follow Me refuses a path that is too tight for the profile', async () => {
    const within = { closed: true, far: 3 },
        loop = (width) => [
            [0, 0],
            [6, 0],
            [6, width],
            [0, width],
        ],
        // two rooms, and a corridor between them
        rooms = (width) => [
            [0, 0],
            [6, 0],
            [6, 4],
            [10, 4],
            [10, 0],
            [16, 0],
            [16, 8 + width],
            [10, 8 + width],
            [10, 4 + width],
            [6, 4 + width],
            [6, 8 + width],
            [0, 8 + width],
        ],
        inner = SQUARE.map(([x, y]) => [-x, y]);
    assert.match(await follow(loop(1.5), inner, within), TIGHT);
    assert.equal(await follow(loop(2.5), inner, within), 'right');
    // no run is too short here, but the two walls of the corridor meet
    assert.equal(await follow(rooms(3), inner, within), 'right');
    for (const width of [2, 1.5, 0.9]) assert.match(await follow(rooms(width), inner, within), TIGHT, `${width}'`);
});

test('Follow Me refuses a path that comes back beside itself, where the solid would run through itself', async () => {
    const inward = (profile, size = 1) => profile.map(([x, y]) => [-x * size, y * size]),
        back = (gap) => [
            [0, 0],
            [12, 0],
            [12, 10],
            [0, 10],
            [0, gap],
            [10, gap],
        ];
    // the volume of such a solid is right, and so is the run that has the profile
    assert.match(await follow(back(0.5), inward(ANGLE), { on: 1, far: 5 }), TIGHT);
    assert.equal(await follow(back(2.5), inward(ANGLE), { on: 1, far: 5 }), 'right');
    const diamond = [
            [0.65, 0],
            [1.3, 0.65],
            [0.65, 1.3],
            [0, 0.65],
        ],
        within = [
            [11, -9],
            [11, -1],
            [0, -1],
            [0, -10],
            [12, -10],
            [12, 0],
            [0, 0],
        ];
    assert.match(await follow(within, diamond, { on: 1, far: 5 }), TIGHT);
});

test('Follow Me takes a closed path that has no stretch clear of corners for the profile', async () => {
    const star = Array.from({ length: 8 }, (_, i) => {
        const out = i % 2 ? 3.6 : 6;
        return [out * Math.cos((i * Math.PI) / 4), out * Math.sin((i * Math.PI) / 4)];
    });
    const sill = [
        [0, 0],
        [-3.5, 0],
        [-0.2, 0.8],
        [-0.1, 0.9],
        [0, 1],
    ];
    assert.equal(await follow(star, sill, { closed: true, on: 1, far: 2 }), 'right');
    assert.equal(await follow(star, under(sill, -0.5), { closed: true, on: 1, far: 2 }), 'right');
});

test('Follow Me keeps a profile square at both ends of a path that is nearly straight', async () => {
    for (const bend of [0.005, 0.01, 0.1])
        for (const far of [0, 10]) {
            const path = [
                [0, 0],
                [10, 0],
                [20, bend],
            ];
            for (const profile of [SQUARE, ANGLE])
                assert.equal(await follow(path, profile, { far }), 'right', `${bend}' at ${far}'`);
        }
});

// Limitation: follow-me-needs-a-flat-straight-path
test('Follow Me goes round a closed path with a slight bend, or says that it cannot', async () => {
    for (const [bend, expected] of /** @type {[number, RegExp][]} */ ([
        [0.000003, /^right$/], // less than a micrometer, which counts as straight
        [0.001, STRAIGHT],
        [0.005, STRAIGHT],
        [0.01, /^right$/],
        [0.1, /^right$/],
    ])) {
        const path = [
            [0, 0],
            [10, -bend],
            [20, 0],
            [20, 15],
            [0, 15],
        ];
        for (const on of [0, 2])
            assert.match(await follow(path, under(ANGLE), { closed: true, far: 3, on }), expected, `${bend}', ${on}`);
    }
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

/** An angle with equal legs. Turned about its diagonal, it has the same volume. */
const EQUAL_ANGLE = [
    [0, 0],
    [0.5, 0],
    [0.5, 0.25],
    [0.25, 0.25],
    [0.25, 0.5],
    [0, 0.5],
];

test('Follow Me turns no profile whose turned copy has the same volume', async () => {
    for (const [path, options] of /** @type {[number[][], object][]} */ ([
        [ROOM, { closed: true, far: 6 }],
        [BEND, { far: 8 }],
    ]))
        assert.deepEqual(await tally(everyStart(EQUAL_ANGLE).map((outline) => [path, outline, options])), {
            right: 12,
        });
});

/** A kernel whose `sweep` turns the profile: drawn again, its outline starts at the next corner, and the option is lost. */
const turning = {
    ...K,
    sweep: async (model, { profileFaceId, pathEdgeIds }) => {
        const q = K.query(model),
            { outline, edgeIds } = q.face(profileFaceId),
            points = outline.map((v) => q.position(v));
        await K.erase(model, { entityIds: [profileFaceId, ...edgeIds] });
        const { created } = await K.draw.line(model, { points, closed: true });
        return K.sweep(model, { profileFaceId: created.faces[0], pathEdgeIds });
    },
};

test('Follow Me refuses a solid that the kernel turned', async () => {
    for (const [path, options] of /** @type {[number[][], object][]} */ ([
        [BEND, { far: 8 }],
        [KA1_PATHS[0], { far: 8 }],
        [ROOM, { closed: true, far: 6 }],
    ]))
        assert.match(await follow(path, EQUAL_ANGLE, { ...options, kernel: turning }), TURNED);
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
    // where the miter cuts off the inner side of a molding, and the run beside it is lower there
    const rising = WEDGE.map(([x, y]) => [x - 1, y]);
    assert.equal(await follow(ROOM, rising, { closed, far: 0.7 }), 'right');
    // past the end of its run, where the run beside it goes on
    assert.equal(await follow(ROOM, SQUARE, { closed, far: -0.5 }), 'right');
    // and where there is nothing: the solid would not be where the profile is
    assert.match(await follow(ROOM, SQUARE, { closed, far: -3 }), TURNED);
    assert.match(await follow(BEND, SQUARE, { far: -0.5 }), TURNED);
});

test('a profile a tenth of a degree off square makes a solid, and one half a degree off is refused as not square', async () => {
    const corners = [
            [0, 0],
            [12, 0],
            [12, 9],
            [0, 9],
        ],
        profile = BESIDE(under(ANGLE, 0.5), 0.5),
        { area, side } = sizeOf(profile);
    for (const degrees of [0.1, 0.5, 0.9])
        for (const [count, closed] of /** @type {[number, boolean][]} */ ([
            [4, true],
            [3, false],
            [2, false],
        ]))
            for (const leaning of [false, true]) {
                const path = corners.slice(0, count),
                    core = await createCore();
                await ok(core.run('line', { points: path.map(([x, y]) => ft(x, y, 0)), closed }));
                const around = core.edges().map((e) => e.id);
                // turned in plan about its middle, or leaning along the path
                const turn = (degrees * Math.PI) / 180,
                    points = profile.map(([x, z]) =>
                        leaning
                            ? ft(6 + z * Math.sin(turn), -x, z * Math.cos(turn))
                            : ft(6 + (x - side) * Math.sin(turn), -side - (x - side) * Math.cos(turn), z),
                    );
                await ok(core.run('line', { points, closed: true }));
                const face = core.faces().find((f) => Math.abs(f.normal[2]) < 0.5).id,
                    r = await core.run('followMe', { path: around, profile: face }),
                    name = `${degrees}°, ${count} points, ${leaning ? 'leaning' : 'turned'}`;
                if (degrees > 0.1) assert.match(r.message, SLANTED, name);
                else {
                    const volume = ft3(volumeOf(core, (await ok(r)).instance)),
                        right = area * lengthBeside(runsOf(path, closed), closed, side);
                    assert.ok(Math.abs(volume / right - 1) < 1e-6, `${name}: ${volume}, not ${right}`);
                }
            }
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
    // and not that it is too large, where it is that too
    const core = await createCore();
    await ok(core.run('line', { points: level(0, 0, 12, 8), closed: true }));
    const path = core.faces()[0].edges,
        points = [ft(4, 0, 0), ft(4, 0, 1), ft(9, 5, 1), ft(9, 5, 0)];
    const [profile] = (await ok(core.run('line', { points, closed: true }))).faces;
    assert.match((await core.run('followMe', { path, profile })).message, SLANTED);
});

test('Follow Me keeps what the 426 cases do not hold', async () => {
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
        const cases = everyStart(BESIDE(profile, 6)).map((outline) => [KA1_PATHS[0], outline]);
        assert.deepEqual(await tally(cases), { right: cases.length });
    }
    // a 6" fascia on a gable: where it was missing at the apex, that was less than a thousandth of the volume
    const gable = [
        [0, 0],
        [24, 0],
        [24, 16],
        [12, 24],
        [0, 16],
    ];
    assert.equal(await follow(gable, under(SQUARE, 0.5), { closed: true, far: 12 }), 'right');
    // next to a bend of an open path
    const centered = SQUARE.map(([x, y]) => [x - 0.5, y - 0.5]);
    for (const far of [9.5, 9.75])
        assert.equal(
            await follow(
                [
                    [0, 0],
                    [10, 0],
                    [10, 8],
                ],
                centered,
                { far },
            ),
            'right',
        );
});

test('Follow Me keeps a round rail and a cove where they were drawn', async () => {
    // three feet beside the path, which is 36' long there when it is open, and 64' when it is closed
    const rail = (core) => core.run('circle', { center: ft(6, -3, 0), radius: FT, normal: [1, 0, 0] });
    const cove = async (core) => {
        await ok(core.run('line', { points: [ft(6, -3, 1), ft(6, -3, 0), ft(6, -4, 0)] }));
        const bulge = ft(6, -3 - Math.SQRT1_2, Math.SQRT1_2);
        return core.run('arc', { start: ft(6, -3, 1), end: ft(6, -4, 0), bulge });
    };
    for (const [path, closed, draw, low, volume] of /** @type {[number[][], boolean, Function, number, number][]} */ ([
        [BEND, false, rail, -1, 36 * Math.PI],
        // the centroid of a quarter circle is 4 / (3 pi) of its radius away from its straight sides
        [ROOM, true, cove, 0, (64 + (8 * 4) / (3 * Math.PI)) * (Math.PI / 4)],
    ])) {
        const core = await createCore();
        await ok(core.run('line', { points: path.map(([x, y]) => ft(x, y, 0)), closed }));
        const around = core.edges().map((e) => e.id);
        await ok(draw(core));
        const profile = core.faces().find((f) => Math.abs(f.normal[0]) > 0.5).id;
        const { instance } = await ok(core.run('followMe', { path: around, profile }));
        const { definition } = core.read().instances.find((i) => i.id === instance),
            { bounds, volume: made } = core.read().definitions.find((d) => d.id === definition);
        assert.ok(Math.abs(ft3(made) / volume - 1) < 1e-6, `${ft3(made)}, not ${volume}`);
        const reach = [bounds.min[1], bounds.min[2], bounds.max[2]];
        assert.deepEqual(
            reach.map((v) => +(v / FT).toFixed(6) + 0),
            [-4, low, 1],
        );
    }
});

test('Follow Me makes one solid, without a loose point, where the floor of the path ends inside the profile', async () => {
    const core = await createCore();
    await ok(core.run('line', { points: level(-8, -5, 0, 5), closed: true }));
    const around = core.edges().map((e) => e.id);
    // a half round from a little under the floor, whose side is at x = 0
    await ok(core.run('line', { points: [ft(-1, 0, -0.25), ft(1, 0, -0.25)] }));
    await ok(core.run('arc', { start: ft(1, 0, -0.25), end: ft(-1, 0, -0.25), bulge: ft(0, 0, 0.75) }));
    const profile = core.faces().find((f) => Math.abs(f.normal[1]) > 0.5).id;
    const { instance } = await ok(core.run('followMe', { path: around, profile }));
    const { definition } = core.read().instances.find((i) => i.id === instance);
    assert.deepEqual(core.read().definitions.find((d) => d.id === definition).closed, [true]);
});

test('Follow Me in a group puts the solid where the profile was drawn, and takes one undo', async () => {
    const core = await createCore();
    const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 12, 8) }))).faces;
    const { instance: inside } = await ok(core.run('makeGroup', { faces: [face] }));
    const quarter = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, ...ft(30, 5, 2), 1];
    await ok(core.run('transform', { instances: [inside], matrix: quarter }));
    // beside the middle of its first edge, which now stands at x = 30'
    await ok(core.run('line', { points: WEDGE.map(([x, y]) => ft(30 + x, 11, 2 + y)), closed: true, inside }));
    const group = core.read().instances[0],
        [profile, roof] = core.faces(group.definition).sort((a, b) => Math.abs(b.normal[0]) - Math.abs(a.normal[0]));
    const before = core.save();
    const { instance } = await ok(core.run('followMe', { path: roof.edges, profile: profile.id, inside }));
    const made = core.read().instances.find((i) => i.id === instance),
        solid = core.read().definitions.find((d) => d.id === made.definition);
    assert.deepEqual(made.matrix, group.matrix);
    const { area, side: out } = sizeOf(WEDGE);
    assert.ok(Math.abs(ft3(solid.volume) - area * (40 + 8 * out)) < 1e-6);
    assert.deepEqual(core.history().undo.at(-1), 'Follow Me');
    await ok(core.undo());
    assert.deepEqual(core.save(), before);
});

test('Follow Me refuses what the kernel cannot measure, or finds a problem in', async () => {
    for (const blind of [
        { massProperties: () => null },
        { classifyPointInBody: () => 'unknown' },
        { problems: [{}] },
    ]) {
        let blinded = false;
        const query = (model) => {
            const q = K.query(model);
            if (blinded) Object.assign(q, blind);
            return q;
        };
        const validate = (model) => (blinded && blind.problems ? { problems: blind.problems } : K.validate(model));
        const core = await createCore({ kernel: { ...K, query, validate } });
        await ok(core.run('line', { points: [ft(0, 0, 0), ft(0, 20, 0)] }));
        const path = core.edges().map((e) => e.id);
        const { faces } = await ok(
            core.run('line', { points: [ft(0, 0, 0), ft(1, 0, 0), ft(1, 0, 1), ft(0, 0, 1)], closed: true }),
        );
        blinded = true;
        const { message } = await core.run('followMe', { path, profile: faces[0] });
        blinded = false;
        assert.match(message, blind.problems ? /^Follow Me could not make a clean solid/ : /^Follow Me would/);
        assert.deepEqual(core.read().instances, []);
        await ok(core.run('followMe', { path, profile: faces[0] }));
    }
});

// ── A push that leaves an open shape ──

test('a push goes on without a warning when the kernel cannot say whether the shape is closed', async () => {
    let asked = 0;
    const bodyOf = () => {
        asked++;
        return null;
    };
    const query = (model) => Object.assign(K.query(model), { bodyOf });
    const core = await createCore({ kernel: { ...K, query } });
    const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 8, 6) }))).faces;
    const { ok: done, message } = await core.run('push', { face, distance: FT });
    assert.ok(asked, 'the push asked the kernel of this test');
    assert.deepEqual([done, message], [true, '']);
});

const shape = (core, id = 'root') => {
    const { solids, volume } = core.read().definitions.find((d) => d.id === id);
    return { solids, volume: Number(ft3(volume ?? 0).toFixed(2)) };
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

/** An upright face of 5' high along the right side of what was drawn. With it the shape no longer lies in one plane. */
async function withWall(core, x, depth) {
    await ok(core.run('rectangle', { corners: [ft(x, 0, 0), ft(x, depth, 0), ft(x, depth, 5), ft(x, 0, 5)] }));
    return core;
}

test('a push beside a flat face of a shape with a wall gives a solid: BUG-9', async () => {
    for (const [make, height, volume] of /** @type {[() => Promise<any>, number, number][]} */ ([
        [async () => withWall(await dividedSquare(), 10, 10), 3, 150],
        [async () => withWall(await dividedFloor(), 20, 14), 9, 297],
    ])) {
        const core = await make(),
            face = core.faces().sort((a, b) => b.holes.length - a.holes.length)[0].id;
        await ok(core.run('push', { face, distance: height * FT }));
        assert.deepEqual(shape(core), { solids: 1, volume });
        await ok(core.run('push', { face, distance: 2 * FT, correct: true }));
        assert.deepEqual(shape(core), { solids: 1, volume: (volume * 2) / height });
    }
});

test('each room of a divided floor with a wall becomes part of a solid, whatever was pushed before it', async () => {
    for (const order of [
        [0, 10, 20],
        [0, 20, 10],
    ]) {
        const core = await createCore();
        await ok(core.run('rectangle', { corners: level(0, 0, 40, 10) }));
        for (const x of [10, 20, 30]) await ok(core.run('line', { points: [ft(x, 0, 0), ft(x, 10, 0)] }));
        await withWall(core, 40, 10);
        for (const [i, x] of order.entries()) {
            const within = ([at]) => at > (x - 0.1) * FT && at < (x + 10.1) * FT;
            const room = core.faces().find((f) => Math.abs(f.normal[2]) > 0.9 && f.outline.every(within));
            const pushed = await core.run('push', { face: room.id, distance: 3 * FT * Math.sign(room.normal[2]) });
            assert.deepEqual([pushed.ok, pushed.message], [true, ''], `the room at ${x}'`);
            assert.equal(shape(core).volume, 300 * (i + 1));
        }
        assert.equal(shape(core).solids, 1);
    }
});

// No drawing is known where every way is refused, so the kernel of this test refuses all but its plain push.
test('a push that leaves an open shape in every way says so, and what it says gives the solid', async () => {
    let refuses = false;
    const no = { ok: false, error: { code: 'cannot-build', message: 'Not here.' }, notices: [] },
        offset = (/** @type {K.Model} */ model, /** @type {any} */ operands, /** @type {any} */ options) =>
            refuses && operands.mode === 'wall' ? no : K.offset(model, operands, options),
        extract = (/** @type {K.Model} */ model, /** @type {any} */ operands) =>
            refuses ? no : K.extract(model, operands);
    for (const inGroup of [false, true]) {
        const core = await createCore({ kernel: { ...K, offset, extract } });
        await ok(core.run('rectangle', { corners: level(0, 0, 10, 10) }));
        await ok(core.run('line', { points: [ft(5, 0, 0), ft(5, 10, 0)] }));
        const faces = core.faces().map((f) => f.id),
            inside = inGroup ? (await ok(core.run('makeGroup', { faces }))).instance : null,
            id = inGroup ? core.read().instances[0].definition : 'root',
            half = core.faces(id).find((f) => f.outline.every(([x]) => x < 5.1 * FT)),
            push = (to = inside, face = half.id) => core.run('push', { face, distance: 3 * FT, inside: to });
        refuses = true;
        assert.deepEqual(await push(), {
            ok: true,
            value: { faces: [half.id] },
            message: `The faces beside it stayed joined to it, so this is not a closed solid. ${
                inGroup
                    ? 'Undo, erase the faces and lines beside it, then push it again.'
                    : 'Undo, make this face a group with G, then push it inside the group.'
            }`,
        });
        assert.deepEqual(shape(core, id), { solids: 0, volume: 0 });
        await ok(core.undo());
        if (inGroup) {
            const others = core.faces(id).filter((f) => f.id !== half.id),
                lines = core.edges(id).filter((e) => !half.edges.includes(e.id));
            await ok(core.run('erase', { entities: [...others, ...lines].map((x) => x.id), inside }));
            assert.equal((await push()).message, '');
            assert.deepEqual(shape(core, id), { solids: 1, volume: 150 });
        } else {
            const { instance } = await ok(core.run('makeGroup', { faces: [half.id] })),
                { definition } = core.read().instances[0];
            assert.equal((await push(instance, core.faces(definition)[0].id)).message, '');
            assert.deepEqual(shape(core, definition), { solids: 1, volume: 150 });
        }
        refuses = false;
    }
});

test('a loose line on a face is no part of the solid that a push makes, and keeps it from nothing', async () => {
    const core = await createCore();
    const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 8, 6) }))).faces;
    await ok(core.run('line', { points: [ft(8, 6, 0), ft(12, 6, 0)] }));
    assert.equal((await core.run('push', { face, distance: 5 * FT })).message, '');
    assert.deepEqual(shape(core), { solids: 1, volume: 240 });
});

test('a push gives no warning when it makes a solid, or when the shape was open before', async () => {
    const silent = async (core, face, distance = FT) => {
        const r = await core.run('push', { face: face.id, distance });
        assert.deepEqual([r.ok, r.message], [true, '']);
    };
    const alone = await createCore();
    await ok(alone.run('rectangle', { corners: level(0, 0, 8, 6) }));
    await silent(alone, alone.faces()[0]);
    assert.equal(shape(alone).solids, 1);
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

test('a floor in a ring moves out of a shape that is not flat too, and the walls close', async () => {
    const core = await dividedFloor();
    await ok(core.run('rectangle', { corners: level(20, 0, 30, 14) }));
    await withWall(core, 0, 14);
    const second = core.faces().find((f) => f.outline.every((p) => p[0] > 19.9 * FT));
    await ok(core.run('inset', { face: second.id, distance: FT }));
    const ring = core.faces().find((f) => f.holes.length && f.outline.every((p) => p[0] > 19.9 * FT));
    const { message } = await core.run('push', { face: ring.id, distance: 9 * FT });
    assert.equal(
        message,
        'The face inside the ring was moved into its own group, “Floor”, so the walls close into a solid.',
    );
    assert.deepEqual(shape(core), { solids: 1, volume: 9 * 44 });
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
