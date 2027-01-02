// A shape that was drawn on a face, and is erased with its whole outline, is taken back: the face is whole again.
// A double click on a face, and then Delete, does that.
import assert from 'node:assert/strict';
import test from 'node:test';
import { toSegment } from '../random/find.mjs';
import { box, FT, faceToward, ft, level, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** The sides of a box of 10 by 10 by 8 feet: a point on each, by feet along the ground and up. On the top the second is depth. */
const SIDES = {
    front: (a, z) => ft(a, 0, z),
    right: (a, z) => ft(10, a, z),
    back: (a, z) => ft(10 - a, 10, z),
    left: (a, z) => ft(0, 10 - a, z),
    top: (a, y) => ft(a, y * 1.25, 8),
};
/** Rectangles on a side of 10 by 8 feet, by where they touch its outline: from, to, from the ground, up to. */
const SHAPES = {
    window: [3, 7, 2, 6],
    door: [3, 7, 0, 6],
    'strip from the ground to the top': [3, 7, 0, 8],
    'rectangle in a corner': [0, 4, 0, 4],
    'rectangle at the upper edge': [3, 7, 4, 8],
};
const drawRectangle = (core, corners) =>
    takesBack(
        core,
        () => core.run('rectangle', { corners }),
        (p) => corners.some((q) => apart(p, q) < 1e-6),
    );
/** What is there, by place. A face may begin at another corner, and a line at its other end. */
function shape(core) {
    const say = (points) => points.map((p) => p.map((v) => +v.toFixed(9) || 0).join()).sort(),
        [{ counts, closed }] = core.read().definitions;
    return {
        counts,
        closed,
        faces: core
            .faces()
            .map((f) => [f.outline, ...f.holes].map(say).join(' without '))
            .sort(),
        lines: core
            .edges()
            .map((e) => say([e.start, e.end]).join(' to ') + (e.wire ? ', loose' : ''))
            .sort(),
    };
}
const apart = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
/** Draw, erase the face with corners only where `isCorner` says, with its outline, and check that the model is as before. */
async function takesBack(core, draw, isCorner) {
    const before = shape(core);
    await ok(draw());
    const drawn = shape(core),
        { id, edges } = core.faces().find((f) => f.outline.every(isCorner));
    await ok(core.run('erase', { entities: [id, ...edges] }));
    assert.deepEqual(shape(core), before);
    await ok(core.undo());
    assert.deepEqual(shape(core), drawn);
    await ok(core.redo());
    assert.deepEqual(shape(core), before);
}

for (const [name, [from, to, low, high]] of Object.entries(SHAPES))
    test(`a ${name}, erased with its outline, leaves the side whole`, async () => {
        for (const at of Object.values(SIDES))
            for (const turned of [false, true]) {
                const core = await createCore(),
                    corners = [at(from, low), at(to, low), at(to, high), at(from, high)];
                await box(core, 0, 0, 10, 10, 8);
                await drawRectangle(core, turned ? corners.reverse() : corners);
            }
    });

test('a circle on a wall, erased with its outline, leaves the wall whole', async () => {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 8);
    const normal = [0, -1, 0],
        face = faceToward(core, normal).id,
        center = ft(5, 0, 4);
    await takesBack(
        core,
        () => core.run('circle', { center, radius: FT, normal, face }),
        (p) => Math.abs(apart(p, center) - FT) < 1e-6,
    );
});

test('a square in a floor, or at its side, leaves the floor whole at any height', async () => {
    for (const z of [0, 3])
        for (const corners of [level(3, 3, 7, 7, z), level(0, 3, 4, 7, z)]) {
            const core = await createCore();
            await ok(core.run('rectangle', { corners: level(0, 0, 10, 10, z) }));
            await drawRectangle(core, corners);
        }
});

/** Whether a face is the rectangle with these corners. Other lines may meet its sides. */
function isRectangle({ outline, holes }, corners) {
    const isCorner = (p, q) => apart(p, q) < 1e-6,
        isOnSide = (p) => corners.some((q, i) => toSegment(p, q, corners[(i + 1) % 4]) < 1e-6);
    return !holes.length && outline.every(isOnSide) && corners.every((q) => outline.some((p) => isCorner(p, q)));
}
/** A building of 10 by 10 by 8 feet, and what the tests do with it. A place on a side is written as in `SHAPES`. */
async function building() {
    const core = await createCore();
    await box(core, 0, 0, 10, 10, 8);
    const cornersOf = (side, [from, to, low, high]) =>
        [
            [from, low],
            [to, low],
            [to, high],
            [from, high],
        ].map((at) => SIDES[side](...at));
    return {
        core,
        /** Draw a rectangle on a side. Answers its corners, by which `named` knows it. */
        async draw(side, where) {
            const corners = cornersOf(side, where);
            await ok(core.run('rectangle', { corners }));
            return corners;
        },
        /** A rectangle and its lines, as a double click selects them. */
        named(corners) {
            const { id, edges } = core.faces().find((f) => isRectangle(f, corners));
            return [id, ...edges];
        },
        erase: (...entities) => ok(core.run('erase', { entities: [...new Set(entities.flat())] })),
        /** The sides that are there as a whole, by name. */
        whole: () =>
            Object.keys(SIDES).filter((side) =>
                core.faces().some((f) => isRectangle(f, cornersOf(side, [0, 10, 0, 8]))),
            ),
    };
}
const ALL_SIDES = Object.keys(SIDES);

/** What else can meet a door of the front at its corners. */
const BESIDE_A_DOOR = {
    'a doorstep': (b) => ok(b.core.run('rectangle', { corners: level(3, -4, 7, 0) })),
    'lines on the floor': async (b) => {
        for (const x of [3, 7]) await ok(b.core.run('line', { points: [ft(x, 0, 0), ft(x, 5, 0)] }));
    },
    'a door around the corner of the building': (b) => b.draw('right', [0, 4, 0, 6]),
};
for (const [name, draw] of Object.entries(BESIDE_A_DOOR))
    test(`a door that meets ${name}, erased with its outline, leaves every side whole`, async () => {
        const b = await building(),
            corner = name.includes('corner');
        await draw(b);
        const before = shape(b.core),
            door = await b.draw('front', corner ? [6, 10, 0, 6] : [3, 7, 0, 6]);
        await b.erase(b.named(door));
        assert.deepEqual(b.whole(), corner ? ALL_SIDES.filter((side) => side !== 'right') : ALL_SIDES);
        assert.deepEqual(shape(b.core), before);
    });

test('shapes that touch each other, or a corner of the building, leave every side whole when all of them go', async () => {
    for (const drawn of [
        {
            front: [
                [1, 4, 0, 6],
                [4, 7, 0, 5],
                [7, 9, 0, 6],
            ],
        },
        { front: [[6, 10, 0, 6]], right: [[0, 4, 0, 6]] },
        { front: [[6, 10, 0, 6]], right: [[3, 7, 2, 6]] },
        { front: [[6, 10, 0, 6]], right: [[3, 7, 0, 6]] },
    ]) {
        const b = await building(),
            before = shape(b.core),
            shapes = [];
        for (const [side, list] of Object.entries(drawn))
            for (const where of list) shapes.push(await b.draw(side, where));
        await b.erase(...shapes.map(b.named));
        assert.deepEqual(shape(b.core), before);
    }
});

test('a line of the wall beside a door, erased with the door, takes the wall along', async () => {
    const b = await building(),
        door = await b.draw('front', [3, 7, 0, 6]);
    const beside = b.core.edges().find((e) => [e.start, e.end].every((p) => p[0] < 3.1 * FT && p[1] + p[2] < 0.1));
    await b.erase(b.named(door), beside.id);
    assert.deepEqual(
        b.whole(),
        ALL_SIDES.filter((side) => side !== 'front'),
    );
});

test('a face keeps its color when a shape that was drawn on it goes', async () => {
    const [RED, BLUE] = ['#cc2200', '#0022cc'];
    for (const wall of [RED, null])
        for (const where of [SHAPES.window, SHAPES.door])
            for (const onlyLines of [false, true]) {
                const b = await building();
                if (wall) await ok(b.core.run('paint', { faces: [faceToward(b.core, [0, -1, 0]).id], color: wall }));
                const [id, ...lines] = b.named(await b.draw('front', where));
                await ok(b.core.run('paint', { faces: [id], color: BLUE }));
                const drawn = b.core.save();
                // the lower line of a door is a part of the wall's own side, and goes only with the whole outline
                await b.erase(onlyLines ? lines : [id, ...lines]);
                assert.equal(faceToward(b.core, [0, -1, 0]).color, wall);
                await ok(b.core.undo());
                assert.equal(b.core.save(), drawn);
            }
});

test('a wall keeps its color when a shape beside another goes, or a shape loses one line', async () => {
    const [RED, GREEN] = ['#cc2200', '#22cc00'];
    /** What goes, of two windows that share a side: one of them, or the upper line of the other. */
    const going = {
        'one of them': (b, windows) => b.named(windows[0]),
        'a line of one': (b, windows) => {
            const [[x0], , [x1, , high]] = windows[1],
                isUpper = (e) =>
                    [e.start, e.end].every((p) => Math.abs(p[2] - high) < 1e-6 && p[0] >= x0 && p[0] <= x1);
            return [b.core.edges().find((e) => isUpper(e) && e.start[1] < 1e-6).id];
        },
    };
    for (const wall of [GREEN, null])
        for (const [what, pick] of Object.entries(going)) {
            const b = await building(),
                windows = [await b.draw('front', [2, 4, 2, 6]), await b.draw('front', [4, 6, 2, 6])],
                front = () => b.core.faces().find((f) => f.normal[1] < -0.9 && f.outline.some((p) => p[0] < 1e-6));
            if (wall) await ok(b.core.run('paint', { faces: [front().id], color: wall }));
            await ok(b.core.run('paint', { faces: [b.named(windows[1])[0]], color: RED }));
            await b.erase(pick(b, windows));
            assert.equal(front().color, wall, what);
        }
});

test('shapes on two walls that meet, erased together, leave both walls whole where another shape stays at the corner', async () => {
    for (const [stays, right] of [
        [[[8, 10, 3, 6]], [0, 3, 6, 8]],
        [
            [
                [8, 10, 0, 3],
                [8, 10, 6, 8],
            ],
            [0, 3, 3, 6],
        ],
    ]) {
        const b = await building();
        for (const where of stays) await b.draw('front', where);
        const before = shape(b.core),
            shapes = [await b.draw('front', [2, 4, 0, 6]), await b.draw('right', right)];
        await b.erase(...shapes.map(b.named));
        assert.deepEqual(shape(b.core), before);
    }
});

test('a shape beside a recess or a bay, or around it, leaves the wall and the recess whole', async () => {
    for (const depth of [-0.5, 0.5])
        for (const [where, x] of /** @type {[number[], number][]} */ ([
            [[3, 7, 2, 6], 3],
            [[6, 8, 3, 5], 8],
        ])) {
            const b = await building(),
                [window] = b.named(await b.draw('front', [4, 6, 3, 5]));
            await ok(b.core.run('push', { face: window, distance: depth * FT }));
            const before = shape(b.core);
            await b.draw('front', where);
            const { id, edges } = b.core
                .faces()
                .find(
                    (f) =>
                        f.normal[1] < -0.9
                        && f.outline.length === 4
                        && f.outline.some((p) => apart(p, ft(x, 0, where[2])) < 1e-6),
                );
            await b.erase(id, edges);
            assert.deepEqual(shape(b.core), before);
        }
});

/** A line across a side of a building, and what lies on one side of it. */
const PARTS = {
    'a band along the floor': ['front', [0, 2], [10, 2], [0, 10, 0, 2]],
    'most of a wall': ['front', [0, 6], [10, 6], [0, 10, 0, 6]],
    'a half of a wall': ['front', [5, 0], [5, 8], [0, 5, 0, 8]],
    'a half of a roof': ['top', [5, 0], [5, 8], [5, 10, 0, 8]],
};
for (const [name, [side, from, to, [x0, x1, low, high]]] of Object.entries(PARTS))
    test(`${name} of a solid, erased with its outline, leaves every side whole`, async () => {
        const b = await building(),
            before = shape(b.core),
            at = SIDES[side];
        await ok(b.core.run('line', { points: [at(...from), at(...to)] }));
        await b.erase(b.named([at(x0, low), at(x1, low), at(x1, high), at(x0, high)]));
        assert.deepEqual(shape(b.core), before);
    });

/** Shapes that reach all four sides of a wall, by the lines that divide them from the rest of it. */
const FROM_SIDE_TO_SIDE = {
    'a cross': [
        [
            [4, 0],
            [4, 3],
            [0, 3],
        ],
        [
            [6, 0],
            [6, 3],
            [10, 3],
        ],
        [
            [4, 8],
            [4, 5],
            [0, 5],
        ],
        [
            [6, 8],
            [6, 5],
            [10, 5],
        ],
    ],
    'a T': [
        [
            [4, 0],
            [4, 6],
            [0, 6],
        ],
        [
            [6, 0],
            [6, 6],
            [10, 6],
        ],
    ],
};
for (const [name, lines] of Object.entries(FROM_SIDE_TO_SIDE))
    test(`${name} from side to side of a wall, erased with its outline, leaves the wall whole`, async () => {
        const b = await building(),
            before = shape(b.core);
        for (const line of lines) await ok(b.core.run('line', { points: line.map(([a, z]) => SIDES.front(a, z)) }));
        const { id, edges } = b.core.faces().find((f) => f.normal[1] < -0.9 && f.outline.length >= 8);
        await b.erase(id, edges);
        assert.deepEqual(shape(b.core), before);
    });

test('a circle over a side of a rectangle, erased in both its parts, leaves the wall whole', async () => {
    const b = await building(),
        sides = b.whole(),
        isWall = (f) => f.outline.some((p) => p[0] < 1e-6),
        isInCircle = (f) => f.outline.every((p) => p[0] > 3.4 * FT);
    await b.draw('front', [1, 4, 3.5, 4.5]);
    const { id: face, normal } = b.core.faces().find((f) => f.normal[1] < -0.9 && isWall(f));
    await ok(b.core.run('circle', { center: ft(5, 0, 4), radius: 1.5 * FT, normal, face }));
    const parts = b.core.faces().filter((f) => f.normal[1] < -0.9 && !isWall(f) && isInCircle(f));
    assert.equal(parts.length, 2);
    await b.erase(...parts.map((f) => [f.id, ...f.edges]));
    // of the rectangle three open lines are left
    assert.deepEqual(b.whole(), sides);
    assert.equal(b.core.edges().filter((e) => e.wire).length, 3);
});

test('a part of a single face, erased with its outline, takes the other part along, and no line of it', async () => {
    for (const at of [(a, b) => ft(a, b, 0), (a, b) => ft(a, 0, b)]) {
        const core = await createCore(),
            left = [at(0, 0), at(5, 0), at(5, 4), at(0, 4)],
            right = [at(5, 0), at(9, 0), at(9, 4), at(5, 4)];
        for (const corners of [left, right]) await ok(core.run('rectangle', { corners }));
        const { id, edges } = core.faces().find((f) => isRectangle(f, left));
        await ok(core.run('erase', { entities: [id, ...edges] }));
        const say = (ends) => ends.map((p) => p.map((v) => +v.toFixed(6) || 0).join()).sort();
        assert.deepEqual(core.faces(), []);
        assert.deepEqual(
            core
                .edges()
                .map((e) => say([e.start, e.end]))
                .sort(),
            [right.slice(0, 2), right.slice(1, 3), right.slice(2)].map(say).sort(),
        );
    }
});

test('a wall that is erased with its outline goes, with a window or a door in it', async () => {
    for (const where of [null, SHAPES.window, SHAPES.door]) {
        const b = await building();
        if (where) await b.draw('front', where);
        const { id, edges } = b.core.faces().find((f) => f.normal[1] < -0.9 && f.outline.some((p) => p[0] < 1e-6));
        await b.erase(id, edges);
        // the faces beside it lose a line, so the back is left
        assert.deepEqual(b.whole(), ['back']);
        assert.equal(b.core.faces().length, 1);
    }
});

test('a face erased without its outline leaves a hole', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 10, 10) }));
    await ok(core.run('rectangle', { corners: level(3, 3, 7, 7) }));
    const inner = core.faces().find((f) => f.outline.every((p) => p[0] > 2 * FT));
    await ok(core.run('erase', { entities: [inner.id] }));
    assert.deepEqual(
        core.faces().map((f) => f.holes.length),
        [1],
    );
    assert.equal(core.edges().length, 8);
});
