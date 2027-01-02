// The limits that users meet, each with its entry in docs/limitations/live. A limit that has an older test keeps it there.
// A test that fails here says that the limit moved: correct its entry, or retire it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, faceToward, FT, ft, ft3, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const RED = '#ff0000',
    GREEN = '#00ff00';

/** What is loose in the root, or in the definition that an instance places. */
function shape(core, instance) {
    const { definitions, instances } = core.read(),
        id = instance ? instances.find((i) => i.id === instance).definition : 'root';
    const { counts, volume, closed } = definitions.find((d) => d.id === id);
    return { faces: counts.faceCount, volume: volume && Number(ft3(volume).toFixed(2)), closed };
}
/** How many faces have each paint, in the root or in the definition that an instance places. */
function paint(core, instance) {
    const id = instance ? core.read().instances.find((i) => i.id === instance).definition : 'root',
        count = {};
    for (const { color } of core.faces(id)) count[color ?? 'none'] = (count[color ?? 'none'] ?? 0) + 1;
    return count;
}
const group = async (core, faces = core.faces().map((f) => f.id)) =>
    (await ok(core.run('makeGroup', { faces }))).instance;
/** Erases the loose lines. */
async function eraseLines(core) {
    const lines = core.edges().filter((e) => e.wire);
    await ok(core.run('erase', { entities: lines.map((e) => e.id) }));
}
/** A line from the corner of a 4 ft box, and an arc back to it. */
async function outlineWithArc(core) {
    await ok(core.run('line', { points: [ft(4, 4, 0), ft(8, 5, 0)] }));
    return (await ok(core.run('arc', { start: ft(8, 5, 0), end: ft(4, 4, 0), bulge: ft(5.5, 6, 0) }))).faces;
}

// Limitation: arched-shape-on-a-single-face
test('a shape deleted from an arched wall takes a single face along, and leaves a solid whole', async () => {
    for (const isSolid of [false, true]) {
        const core = await createCore();
        await ok(core.run('line', { points: [ft(0, 0, 5), ft(0, 0, 0), ft(10, 0, 0), ft(10, 0, 5)] }));
        await ok(core.run('arc', { start: ft(10, 0, 5), end: ft(0, 0, 5), bulge: ft(5, 0, 8) }));
        const wall = core.faces()[0];
        // away from the side on which the window is drawn
        if (isSolid) await ok(core.run('push', { face: wall.id, distance: 3 * FT * -wall.normal[1] }));
        const whole = shape(core),
            [x0, x1, low, high] = [3, 7, 2, 5];
        const corners = [ft(x0, 0, low), ft(x1, 0, low), ft(x1, 0, high), ft(x0, 0, high)];
        const { faces } = await ok(core.run('rectangle', { corners })),
            window = core.faces().find((f) => faces.includes(f.id) && f.outline.every((p) => p[2] > FT));
        assert.equal(shape(core).faces, whole.faces + 1);
        await ok(core.run('erase', { entities: [window.id, ...window.edges] }));
        assert.deepEqual(shape(core), isSolid ? whole : { faces: 0, volume: null, closed: [false] });
    }
});

/** Erases a face with its outline, as a double click and Delete do. */
async function eraseWithOutline(core, face) {
    const { edges } = core.faces().find((f) => f.id === face);
    await ok(core.run('erase', { entities: [face, ...edges] }));
}
const upright = (x0, x1, low, high) => [ft(x0, 0, low), ft(x1, 0, low), ft(x1, 0, high), ft(x0, 0, high)];

/** Walls with a shape that take the wall along: how each is drawn, and a line that ends on a straight side of what has the arc. */
const ARCHED = {
    'an arched door on a single face': {
        wall: (core) => ok(core.run('rectangle', { corners: upright(0, 10, 0, 8) })),
        async shape(core) {
            await ok(core.run('line', { points: [ft(3, 0, 4), ft(3, 0, 1), ft(6, 0, 1), ft(6, 0, 4)] }));
            return ok(core.run('arc', { start: ft(6, 0, 4), end: ft(3, 0, 4), bulge: ft(4.5, 0, 5.5) }));
        },
        line: [ft(3, 0, 2), ft(2, 0, 2)],
    },
    'a window on an arched single face': {
        async wall(core) {
            await ok(core.run('line', { points: [ft(0, 0, 5), ft(0, 0, 0), ft(10, 0, 0), ft(10, 0, 5)] }));
            await ok(core.run('arc', { start: ft(10, 0, 5), end: ft(0, 0, 5), bulge: ft(5, 0, 8) }));
        },
        shape: (core) => ok(core.run('rectangle', { corners: upright(3, 7, 1, 4) })),
        line: [ft(0, 0, 2), ft(-1, 0, 2)],
    },
    'a rectangle over the edge of a round recess in a solid': {
        async wall(core) {
            await box(core, 0, 0, 10, 10, 8);
            const { id: face, normal } = faceToward(core, [0, -1, 0]),
                { faces } = await ok(core.run('circle', { center: ft(5, 0, 4), radius: 1.5 * FT, normal, face }));
            await ok(core.run('push', { face: faces[0], distance: -0.5 * FT }));
        },
        shape: (core) => ok(core.run('rectangle', { corners: upright(1, 4, 3.5, 4.5) })),
        line: [ft(1, 0, 4), ft(0.5, 0, 4)],
    },
};
// Limitation: arched-shape-on-a-single-face
test('an arched shape takes the wall along, unless a line ends on a side of it', async () => {
    const isOn = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 1e-6;
    for (const [name, { wall, shape: draw, line }] of Object.entries(ARCHED))
        for (const withLine of [false, true]) {
            const core = await createCore(),
                /** How many faces there are that hold a corner of the wall, on the ground at its left end. */
                walls = () => core.faces().filter((f) => f.outline.some((p) => isOn(p, [0, 0, 0]))).length;
            await wall(core);
            const before = walls();
            await draw(core);
            const drawn = core
                .faces()
                .find(
                    (f) => f.outline.length === 4 && f.outline.every((p) => Math.abs(p[1]) < 1e-6 && p[2] > 0.9 * FT),
                );
            if (withLine) await ok(core.run('line', { points: line }));
            await eraseWithOutline(core, drawn.id);
            if (withLine) {
                const end = line[1];
                await ok(
                    core.run('erase', {
                        entities: [core.edges().find((e) => [e.start, e.end].some((p) => isOn(p, end))).id],
                    }),
                );
            }
            assert.equal(walls(), withLine ? before : before - 1, name);
        }
});

const circleOnFront = async (core, x, z) => {
    const { id: face, normal } = faceToward(core, [0, -1, 0]);
    return ok(core.run('circle', { center: ft(x, 0, z), radius: FT, normal, face }));
};
/** What is drawn on the front of a box before the circle that takes it along, and after it. */
const IN_ITS_WAY = {
    'a circle': { before: (core) => circleOnFront(core, 6, 6) },
    'a line that ends on the front': {
        before: (core) => ok(core.run('line', { points: [ft(0, 0, 4.5), ft(9, 0, 4.5)] })),
    },
    'a window': { after: (core) => ok(core.run('rectangle', { corners: upright(7, 9, 2, 6) })) },
};
// Limitation: arched-shape-on-a-single-face
test('a circle that something touches or crosses takes the side of a solid along, unless a line ends on it', async () => {
    const far = ft(4.9, 0, 3.2);
    /** How many of the walls are left that have the lower left corner of the front. */
    async function wallsLeft(/** @type {{ before?: any, after?: any }} */ { before, after }, withLine) {
        const core = await createCore();
        await box(core, 0, 0, 10, 10, 8);
        await before?.(core);
        const { faces } = await circleOnFront(core, 6, 4);
        await after?.(core);
        if (withLine) await ok(core.run('line', { points: [ft(5.4, 0, 3.2), far] }));
        await eraseWithOutline(core, faces[0]);
        if (withLine) {
            const line = core
                .edges()
                .find((e) => [e.start, e.end].some((p) => Math.hypot(...p.map((v, i) => v - far[i])) < 1e-6));
            await ok(core.run('erase', { entities: [line.id] }));
        }
        return core.faces().filter((f) => f.outline.some((p) => Math.hypot(...p) < 1e-6)).length;
    }
    for (const [name, way] of Object.entries(IN_ITS_WAY)) {
        assert.equal(await wallsLeft(way, false), 2, name);
        assert.equal(await wallsLeft(way, true), 3, name);
    }
});

// Limitation: combining-needs-solids
test('Union, Subtract and Intersect refuse a group that is only an open shape, until it is closed', async () => {
    const core = await createCore();
    await box(core, 1, 1, 3, 3, 1);
    await ok(core.run('erase', { entities: [faceToward(core, UP).id] }));
    const tray = await group(core);
    await ok(core.run('rectangle', { corners: level(-1, -1, 3, 3, 1) }));
    const flat = await group(core),
        solid = await boxGroup(core, 0, 0, 2, 2, 2);
    const pairs = [
        [tray, solid],
        [solid, tray],
        [flat, solid],
        [solid, flat],
    ];
    const combine = (kind, pair) => core.run('boolean', { kind, instance: pair[0], other: pair[1] });
    for (const kind of ['unite', 'subtract', 'intersect'])
        for (const pair of pairs) assert.match((await combine(kind, pair)).message, /could not work out exactly/, kind);

    await ok(core.run('rectangle', { corners: level(1, 1, 3, 3, 1), inside: tray }));
    const [face] = core.faces(core.read().instances.find((i) => i.id === flat).definition);
    await ok(core.run('push', { face: face.id, distance: FT, inside: flat }));
    for (const kind of ['unite', 'subtract', 'intersect'])
        for (const pair of pairs) {
            await ok(combine(kind, pair));
            assert.deepEqual(shape(core, pair[0]).closed, [true], kind);
            await ok(core.undo());
        }
});

// Limitation: joining-on-a-floor-is-refused
test('Union refuses a box that stands on the floor of a room and goes through a wall, until the floor is out of the way', async () => {
    const core = await createCore();
    const other = await boxGroup(core, -2, 4, 3, 6, 2);
    await ok(core.run('rectangle', { corners: level(0, 0, 10, 10) }));
    await ok(core.run('inset', { face: core.faces()[0].id, distance: FT }));
    const ring = core.faces().find((f) => f.holes.length);
    await ok(core.run('push', { face: ring.id, distance: 3 * FT * Math.sign(ring.normal[2]) }));
    const room = await group(core),
        before = core.read();
    const refused = await core.run('boolean', { kind: 'unite', instance: room, other });
    const advice =
        /^The bottom of one solid would lie on a flat face beside the other.* Erase that face, try again, then draw it again\.$/;
    assert.deepEqual([refused.ok, core.read()], [false, before]);
    assert.match(refused.message, advice);
    // Explode unites with what is loose, so it says the same
    await ok(core.run('explode', { instance: room }));
    assert.match((await core.run('explode', { instance: other })).message, advice);
    await ok(core.undo());

    // without its floor the walls take the box: 36 × 3, and 5 × 2 × 2 without the piece of 1 × 2 × 2 that is in the wall
    const inside = core.read().instances.find((i) => i.id === room).definition;
    const isFloor = (f) => f.outline.every(([x, y, z]) => Math.abs(z) < 1e-6 && Math.min(x, y) > 0.9 * FT);
    const faces = core
        .faces(inside)
        .filter((f) => isFloor(f) && !f.holes.length)
        .map((f) => f.id);
    await ok(core.run('erase', { entities: faces, inside: room }));
    await ok(core.run('boolean', { kind: 'unite', instance: room, other }));
    assert.equal(shape(core, room).volume, 108 + 20 - 4);
});

// Limitation: copied-faces-become-a-group
test('a copied window outline is a group of its own, and pushing it leaves the wall whole', async () => {
    const core = await createCore();
    await box(core, 0, 0, 20, 1, 9);
    const at = (x0, x1) => [ft(x0, 0, 3), ft(x1, 0, 3), ft(x1, 0, 6), ft(x0, 0, 6)];
    const { faces } = await ok(core.run('rectangle', { corners: at(2, 4) }));
    const copied = await core.run('transform', { entities: faces, matrix: moveBy(6, 0, 0), copy: true });
    assert.equal(copied.message, 'The copied geometry became a group.');
    const {
        instances: [copy],
    } = copied.value;
    const [face] = core.faces(core.read().instances[0].definition);
    await ok(core.run('push', { face: face.id, distance: -FT, inside: copy }));
    assert.deepEqual(shape(core), { faces: 7, volume: 180, closed: [true] });
    // the outline drawn on the wall cuts it
    await ok(core.run('push', { face: faces[0], distance: -FT }));
    assert.equal(shape(core).volume, 174);
});

// Limitation: curve-at-a-corner-makes-no-face
test('an outline closed with an arc makes a face on its own, and none at the corner of a box', async () => {
    const alone = await createCore();
    assert.equal((await outlineWithArc(alone)).length, 1);

    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    assert.deepEqual(await outlineWithArc(core), []);
    assert.deepEqual(shape(core), { faces: 6, volume: 64, closed: [false] });
    await eraseLines(core);
    assert.deepEqual(shape(core).closed, [true]);
});

// Limitation: shape-around-a-round-solid-covers-it
test('a rectangle around a round solid gets no hole for it, unless it is drawn first', async () => {
    const holes = [];
    for (const isFirst of [false, true]) {
        const core = await createCore(),
            ground = () => core.run('rectangle', { corners: level(0, 0, 20, 20) });
        if (isFirst) await ok(ground());
        const { faces } = await ok(core.run('circle', { center: ft(10, 10, 0), radius: 3 * FT, normal: UP })),
            [face] = core.faces().filter((f) => f.id === faces[0]);
        await ok(core.run('push', { face: face.id, distance: 4 * FT * face.normal[2] }));
        if (!isFirst) await ok(ground());
        const flat = core.faces().find((f) => f.outline.length === 4 && f.outline.every((p) => Math.abs(p[2]) < 1e-6));
        holes.push(flat.holes.length);
        // either way it can be pulled up around the solid: 400, and the 3' of the solid above it
        await ok(core.run('push', { face: flat.id, distance: FT * Math.sign(flat.normal[2]) }));
        assert.ok(Math.abs(shape(core).volume - 400 - 27 * Math.PI) < 0.1, `${shape(core).volume}`);
    }
    assert.deepEqual(holes, [0, 1]);
});

// Limitation: explode-needs-closed-solids
test('Explode refuses a group without a solid, and any group while the model holds only loose faces or lines', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 4, 4) }));
    const open = await group(core),
        closed = await boxGroup(core, 10, 0, 14, 4, 4);
    const refused = async (instance, message) => {
        const r = await core.run('explode', { instance });
        assert.equal(r.ok, false);
        assert.match(r.message, message);
    };
    await refused(open, /^Only groups that hold a closed solid can be exploded\.$/);
    for (const loose of [
        () => core.run('rectangle', { corners: level(20, 0, 24, 4) }),
        () => core.run('line', { points: [ft(20, 0, 0), ft(24, 0, 0)] }),
    ]) {
        await ok(loose());
        await refused(
            closed,
            /the model holds no closed solid for that\. Group or erase its loose faces and lines first\.$/,
        );
        await ok(core.undo());
    }
    await ok(core.run('explode', { instance: closed }));
});

// Limitation: face-alone-turns-over
test('a line up from the edge of a lone face turns the face over, and it still pushes into a solid, with the line in place or without it', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 8, 6) }));
    assert.deepEqual(core.faces()[0].normal, UP);
    await ok(core.run('line', { points: [ft(4, 0, 0), ft(4, 0, 3)] }));
    const [face] = core.faces();
    assert.deepEqual(
        face.normal.map((n) => n + 0),
        [0, 0, -1],
    );
    const push = () => ok(core.run('push', { face: face.id, distance: -5 * FT }));
    await push();
    const { solids, volume } = core.read().definitions[0];
    assert.deepEqual([solids, Number(ft3(volume).toFixed(2))], [1, 240], 'with the line, which stays in the wall');
    await ok(core.undo());
    await eraseLines(core);
    await push();
    assert.deepEqual(shape(core), { faces: 6, volume: 240, closed: [true] });
});

// Limitation: flat-face-comes-loose
test('a flat face beside a part that is pulled next to a solid stays behind when the solid moves, until it is pulled too', async () => {
    const core = await createCore(),
        /** The face on the ground of one of three rooms in a row, which begins at x. */
        room = (x) =>
            core
                .faces()
                .find((f) =>
                    f.outline.every((p) => Math.abs(p[2]) < 1e-9 && p[0] > (x - 0.1) * FT && p[0] < (x + 5.1) * FT),
                ),
        pull = ({ id, normal }) => ok(core.run('push', { face: id, distance: 8 * FT * Math.sign(normal[2]) }));
    await ok(core.run('rectangle', { corners: level(0, 0, 15, 10) }));
    for (const x of [5, 10]) await ok(core.run('line', { points: [ft(x, 0, 0), ft(x, 10, 0)] }));
    await pull(room(0));
    await pull(room(5));
    assert.deepEqual(shape(core), { faces: 7, volume: 800, closed: [true, false] });
    const flat = room(10),
        solid = core.faces().flatMap((f) => (f.id === flat.id ? [] : [f.id]));
    await ok(core.run('transform', { entities: solid, matrix: moveBy(0, 0, 1) }));
    assert.deepEqual(room(10), flat);
    await ok(core.undo());
    await pull(flat);
    assert.deepEqual(shape(core), { faces: 6, volume: 1200, closed: [true] });
});

// Limitation: follow-me-needs-a-flat-straight-path
test('Follow Me refuses a path with an arc, and a path that is not flat', async () => {
    for (const [name, args, message] of /** @type {[string, any, RegExp][]} */ ([
        [
            'arc',
            { start: ft(0, 0, 0), end: ft(10, 0, 0), bulge: ft(5, 3, 0) },
            /follows straight edges only; this path has a curved edge/,
        ],
        [
            'line',
            { points: [ft(0, 0, 0), ft(5, 0, 0), ft(5, 5, 0), ft(5, 5, 5)] },
            /needs a flat path; these edges do not lie in one plane/,
        ],
    ])) {
        const core = await createCore();
        await ok(core.run(name, args));
        const path = core.edges().map((e) => e.id);
        const { faces } = await ok(
            core.run('rectangle', { corners: [ft(0, -1, -1), ft(0, 1, -1), ft(0, 1, 1), ft(0, -1, 1)] }),
        );
        const r = await core.run('followMe', { path, profile: faces[0] });
        assert.equal(r.ok, false);
        assert.match(r.message, message);
    }
});

// Limitation: follow-me-needs-a-fitting-profile
test('Follow Me refuses a profile that is slanted, past the end of its path, too large for it, or has a hole', async () => {
    /** A profile across the bottom run of a path, from one place to another, and how high. */
    const across = (x0, y0, x1, y1, high = 1) => [ft(x0, y0, 0), ft(x0, y0, high), ft(x1, y1, high), ft(x1, y1, 0)];
    const hole = [ft(6, -0.3, 0.3), ft(6, -0.3, 0.7), ft(6, -0.7, 0.7), ft(6, -0.7, 0.3)];
    for (const [outlines, message] of /** @type {[number[][][], RegExp][]} */ ([
        [[across(6, 0, 6.1, -1)], /^The profile is not square to the path/],
        [[across(-3, 0, -3, -1)], /not past its end/],
        [[across(6, 0, 6, 5)], /^The profile does not fit around this path/],
        [
            [across(6, 0, 6, -1), hole],
            /^Follow Me takes no profile with a hole yet.* draw the hole on the end of what that made/,
        ],
        [[across(6, 0, 6, -1)], /^$/],
    ])) {
        const core = await createCore();
        await ok(core.run('line', { points: level(0, 0, 12, 8), closed: true }));
        const path = core.faces()[0].edges;
        for (const points of outlines) await ok(core.run('line', { points, closed: true }));
        const upright = core.faces().filter((f) => Math.abs(f.normal[2]) < 0.5),
            profile = upright.find((f) => f.holes.length === outlines.length - 1);
        assert.match((await core.run('followMe', { path, profile: profile.id })).message, message);
    }
});

// Limitation: paint-is-lost-when-solids-combine
test('paint of the second group is lost in a union, a subtraction and an intersection', async () => {
    for (const [kind, left] of Object.entries({
        unite: { [RED]: 6, none: 5 },
        subtract: { [RED]: 6, none: 2 },
        intersect: { [RED]: 4, none: 2 },
    })) {
        const core = await createCore();
        const first = await boxGroup(core, 0, 0, 4, 4, 4),
            second = await boxGroup(core, 2, 2, 6, 6, 6);
        await ok(core.run('paint', { instances: [first], color: RED }));
        await ok(core.run('paint', { instances: [second], color: GREEN }));
        await ok(core.run('boolean', { kind, instance: first, other: second }));
        assert.deepEqual(paint(core, first), left, kind);
    }
});

// Limitation: follow-me-needs-a-fitting-profile
test('a pipe is made by following its outline, and then its hole on the end of that', async () => {
    const core = await createCore(),
        upright = (from, to) => [ft(0, from, from), ft(0, to, from), ft(0, to, to), ft(0, from, to)];
    await ok(core.run('line', { points: [ft(0, 1, 1), ft(10, 1, 1)] }));
    for (const [from, to] of [
        [0, 2],
        [0.5, 1.5],
    ]) {
        const { faces } = await ok(core.run('rectangle', { corners: upright(from, to) })),
            path = core.edges().filter((e) => e.wire);
        await ok(core.run('followMe', { path: path.map((e) => e.id), profile: faces[0] }));
    }
    const { volume, solids, problems } = core.read().definitions.find((d) => d.id === 'root');
    assert.deepEqual([Number(ft3(volume).toFixed(6)), solids, problems, core.read().instances.length], [30, 1, 0, 0]);
});

// Limitation: follow-me-needs-a-fitting-profile
test('a pipe around a closed path is made of two groups with Subtract', async () => {
    const core = await createCore(),
        made = [];
    for (const [from, to] of [
        [0, 2],
        [0.5, 1.5],
    ]) {
        await ok(core.run('line', { points: level(0, 0, 12, 8), closed: true }));
        const points = [ft(6, -from, from), ft(6, -to, from), ft(6, -to, to), ft(6, -from, to)],
            { faces } = await ok(core.run('rectangle', { corners: points })),
            path = core.faces().find((f) => f.id !== faces[0]).edges; // the rectangle can divide one of them
        await ok(core.run('followMe', { path, profile: faces[0] }));
        made.push(await group(core));
    }
    // a frame of 2 by 2 and one of 1 by 1 in its middle
    assert.deepEqual(
        made.map((instance) => shape(core, instance).volume),
        [192, 48],
    );
    await ok(core.run('boolean', { kind: 'subtract', instance: made[0], other: made[1] }));
    assert.equal(shape(core, made[0]).volume, 144);
});

// Limitation: paint-is-lost-when-solids-combine
test('Follow Me loses the paint', async () => {
    const sweep = await createCore();
    await ok(sweep.run('line', { points: [ft(0, 0, 0), ft(10, 0, 0)] }));
    const path = sweep.edges().map((e) => e.id);
    const { faces } = await ok(
        sweep.run('rectangle', { corners: [ft(0, -1, -1), ft(0, 1, -1), ft(0, 1, 1), ft(0, -1, 1)] }),
    );
    await ok(sweep.run('paint', { faces, color: RED }));
    const { instance } = await ok(sweep.run('followMe', { path, profile: faces[0] }));
    assert.deepEqual(paint(sweep, instance), { none: 6 });
});

// Limitation: paint-reaches-every-copy
test('painting a copy paints the original too, until the copy is made unique', async () => {
    const core = await createCore();
    const post = await boxGroup(core, 0, 0, 1, 1, 8);
    const {
        instances: [copy],
    } = await ok(core.run('transform', { instances: [post], matrix: moveBy(10, 0, 0), copy: true }));
    await ok(core.run('paint', { instances: [copy], color: RED }));
    assert.deepEqual([paint(core, post), paint(core, copy)], [{ [RED]: 6 }, { [RED]: 6 }]);
    await ok(core.run('makeUnique', { instance: copy }));
    await ok(core.run('paint', { instances: [copy], color: GREEN }));
    assert.deepEqual([paint(core, post), paint(core, copy)], [{ [RED]: 6 }, { [GREEN]: 6 }]);
});
