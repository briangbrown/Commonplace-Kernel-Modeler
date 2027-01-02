// A copy of loose shapes stays loose (ADR-0051, D016-6): what lands on a face divides it, and no group is made.
// Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, FT, faceToward, ft, ft3, level, model, moveBy, ok, UP } from './helpers.mjs';
import { K } from '../../src/packages.ts';
import { createCore } from './seam.mjs';

const FRONT = [0, -1, 0],
    RED = '#ff0000',
    GREEN = '#00ff00';
/** The corners of an upright rectangle that looks along y. */
const upright = (x0, z0, x1, z1, y = 0) => [ft(x0, y, z0), ft(x1, y, z0), ft(x1, y, z1), ft(x0, y, z1)];
const rectangle = async (core, corners, inside) => (await ok(core.run('rectangle', { corners, inside }))).faces;
/** A frame of 6' around an opening of 4'. Resolves to its face. */
async function frame(core, x) {
    await rectangle(core, level(x, 0, x + 6, 6));
    await ok(core.run('erase', { entities: await rectangle(core, level(x + 1, 1, x + 5, 5)) }));
    return core.faces().find((f) => f.holes.length && f.outline.some((p) => feet(p[0]) === x)).id;
}
const copy = (core, entities, matrix, options) =>
    core.run('transform', { entities, matrix, copy: true, id: 'copy', ...options });
/**
 * What `5x` does, and `/5`: the places k × `by`, or the shares k / count of it.
 * @param {any} core @param {number} n @param {number[]} by
 * @param {{ divide?: boolean, follows?: string[], id?: string, inside?: string }} [options]
 */
const count = (core, n, by, { divide = false, follows = ['copy'], ...options } = {}) =>
    core.run('arrayCopies', {
        matrices: Array.from({ length: n }, (_, i) => moveBy(...by.map((v) => (v * (i + 1)) / (divide ? n : 1)))),
        follows,
        ...options,
    });
/** A quarter, or any other part, of a turn about an upright line. */
function turn(degrees, x, y) {
    const a = (degrees * Math.PI) / 180,
        [c, s] = [Math.cos(a), Math.sin(a)];
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, ...ft(x - c * x + s * y, y - s * x - c * y, 0), 1];
}
/** How often a function of the kernel is called while something runs. */
async function callsOf(holder, name, run) {
    const original = holder[name];
    let calls = 0;
    holder[name] = function (...args) {
        calls++;
        return original.apply(this, args);
    };
    try {
        await run();
    } finally {
        holder[name] = original;
    }
    return calls;
}
/** The solids, their volume and the faces of a definition, which has no problem, no loose point and no group beside it. */
function shape(core, id = 'root', groups = 0) {
    const d = core.read().definitions.find((one) => one.id === id);
    assert.deepEqual([d.problems, d.loosePoints, core.read().instances.length], [0, 0, groups]);
    return [d.solids, Number(ft3(d.volume ?? 0).toFixed(2)), d.counts.faceCount];
}
const feet = (v) => Number((v / FT).toFixed(3));
/** The least and the greatest of one coordinate of the outlines of some faces. */
const spans = (faces, axis) =>
    faces.map((f) => f.outline.map((p) => feet(p[axis]))).map((all) => [Math.min(...all), Math.max(...all)]);
const selectedFaces = (core, id) => core.faces(id).filter((f) => core.selected().faces.includes(f.id));
/** The front of a wall without its openings. */
const inFront = (core, id) => core.faces(id).filter((f) => f.normal[1] < -0.99 && !f.holes.length);
/** A wall of 40' by 1' by 9' with the outline of a window of 3' by 4' on it. Resolves to the window. */
async function wallWithWindow(core, inside) {
    if (!inside) await box(core, 0, 0, 40, 1, 9);
    return rectangle(core, upright(1, 3, 4, 7), inside);
}
/** Everything that can be undone is undone and made again, and each state has the text that it had. */
async function backAndForth(core) {
    const texts = [core.save()];
    while ((await core.undo()).ok) texts.push(core.save());
    for (const text of texts.reverse()) {
        assert.equal(core.save(), text);
        await core.redo();
    }
}

// ── A window along a wall ──

test('a window outline copied seven times along a wall divides it, and all eight are pushed through', async () => {
    const core = await createCore(),
        window = await wallWithWindow(core),
        copied = await copy(core, window, moveBy(5, 0, 0));
    assert.deepEqual([copied.ok, copied.message, shape(core)], [true, '', [1, 360, 8]]);
    assert.equal((await count(core, 7, [5, 0, 0])).message, '');
    assert.deepEqual(shape(core), [1, 360, 14]);
    const windows = inFront(core).sort((a, b) => a.outline[0][0] - b.outline[0][0]);
    assert.deepEqual(
        spans(windows, 0),
        Array.from({ length: 8 }, (_, k) => [1 + 5 * k, 4 + 5 * k]),
    );
    for (const { id } of windows) await ok(core.run('push', { face: id, distance: -FT }));
    assert.deepEqual(shape(core), [1, 360 - 8 * 12, 6 + 8 * 4]);
    await backAndForth(core);
});

for (const { where, by, areas, closed = true } of [
    { where: 'right beside it, where they share a line', by: [3, 0, 0], areas: [12, 12] },
    { where: 'half over it, which makes three parts', by: [2, 0, 0], areas: [4, 8, 8] },
    { where: 'to a corner of it', by: [3, 0, -2], areas: [12, 12] },
    { where: 'over the end of the wall', by: [37.5, 0, 0], areas: [6, 6, 12], closed: false },
    { where: 'down to the ground, as a door', by: [5, 0, -3], areas: [12, 12] },
    { where: 'to the back of the wall', by: [0, 1, 0], areas: [12] },
])
    test(`a window is copied ${where}`, async () => {
        const core = await createCore(),
            window = await wallWithWindow(core);
        assert.equal((await copy(core, window, moveBy(...by))).message, '');
        const sizes = inFront(core).map((f) => {
            const [[x0, x1]] = spans([f], 0),
                [[z0, z1]] = spans([f], 2);
            return +((x1 - x0) * (z1 - z0)).toFixed(2);
        });
        assert.deepEqual(
            sizes.sort((a, b) => a - b),
            areas,
        );
        assert.deepEqual([shape(core).slice(0, 2), core.read().definitions[0].closed], [[1, 360], [closed]]);
        await backAndForth(core);
    });

for (const [what, width, corners, by, cut] of /** @type {[string, number, number[], number[], number][]} */ ([
    ['whose lines cross the top of the wall at three tenths', 18, [2, 3.5, 7, 8.5], [1, 0, 2], 5 * 3.5],
    ['that lies over the first one and the top of the wall', 18, [2, 3.5, 7, 8.5], [0, 0, 2], 5 * 3.5],
    ['that is narrow and passes the top of the wall', 18, [2, 3.5, 4.5, 8.5], [8.5, 0, 2], 2.5 * 3.5],
]))
    test(`a copy ${what} divides it, and lies there once`, async () => {
        const core = await createCore();
        await box(core, 0, 0, width, 1, 9);
        await ok(copy(core, await rectangle(core, upright(...corners)), moveBy(...by)));
        const onWall = () => selectedFaces(core).filter((f) => f.outline.every((p) => p[2] < 9 * FT + 1e-6));
        for (const { id } of onWall()) await ok(core.run('push', { face: id, distance: -FT }));
        assert.equal(shape(core)[1], width * 9 - cut);
        await backAndForth(core);
    });

test('/5 puts the copies between, and another count takes the place of the count before it', async () => {
    const core = await createCore(),
        window = await wallWithWindow(core),
        left = () => spans(inFront(core), 0).map(([x]) => x);
    await ok(copy(core, window, moveBy(30, 0, 0)));
    const once = core.save();
    await ok(count(core, 5, [30, 0, 0], { divide: true, id: 'fifths' }));
    assert.deepEqual(
        left().sort((a, b) => a - b),
        [1, 7, 13, 19, 25, 31],
    );
    const steps = core.history().undo.length;
    await ok(count(core, 3, [30, 0, 0], { divide: true, follows: ['copy', 'fifths'], id: 'thirds' }));
    assert.deepEqual(
        left().sort((a, b) => a - b),
        [1, 11, 21, 31],
    );
    assert.equal(core.history().undo.length, steps);
    await backAndForth(core);
    while (core.history().undo.length >= steps) await ok(core.undo());
    assert.equal(core.save(), once, 'one undo takes the count back, and leaves the copy');
});

test('a count of one takes back the count before it', async () => {
    const core = await createCore(),
        window = await wallWithWindow(core);
    await ok(copy(core, window, moveBy(5, 0, 0)));
    const once = core.save();
    await ok(count(core, 4, [5, 0, 0], { id: 'four' }));
    const r = await count(core, 1, [5, 0, 0], { follows: ['copy', 'four'] });
    assert.deepEqual([r.ok, r.message, core.save()], [true, '', once]);
    assert.equal(core.selected().faces.length, 1);
    await ok(count(core, 2, [5, 0, 0], { follows: ['copy', 'four'] }));
    assert.equal(shape(core)[2], 9);
});

test('a distance typed after a copy takes its place, and a count follows that one', async () => {
    const core = await createCore(),
        window = await wallWithWindow(core);
    await ok(copy(core, window, moveBy(2, 0, 0)));
    await ok(copy(core, window, moveBy(6, 0, 0), { replaces: 'copy' }));
    await ok(count(core, 3, [6, 0, 0]));
    assert.deepEqual(
        spans(inFront(core), 0).map(([x]) => x),
        [1, 7, 13, 19],
    );
    assert.deepEqual(core.history().undo.slice(-2), ['Transform', 'Array']);
});

test('a refused count changes nothing, and says how many copies fit', async () => {
    const core = await createCore();
    await box(core, 0, 0, 40, 1, 9);
    const slit = await rectangle(core, upright(0.1, 3, 0.2, 4));
    await ok(copy(core, slit, moveBy(0.2, 0, 0)));
    await ok(count(core, 3, [0.2, 0, 0], { id: 'three' }));
    const before = [core.save(), core.history()];
    const r = await count(core, 200, [0.2, 0, 0], { follows: ['copy', 'three'] });
    assert.deepEqual(
        [r.ok, r.message],
        [false, 'That is more than one undo could take back. 145 copies fit here: type a smaller count.'],
    );
    assert.deepEqual([core.save(), core.history()], before);
    // the first copy shows what each needs, so nothing is drawn that is too much
    const strips = await createCore();
    await box(strips, 0, 0, 100, 1, 9);
    await rectangle(strips, upright(1, 1, 4, 7));
    for (let x = 1.1; x < 3.95; x += 0.1) await ok(strips.run('line', { points: [ft(x, 0, 1), ft(x, 0, 7)] }));
    const all = inFront(strips).map((f) => f.id);
    await ok(copy(strips, all, moveBy(5, 0, 0)));
    const drawn = await callsOf(K.draw, 'line', async () => {
        assert.match((await count(strips, 15, [5, 0, 0])).message, / 5 copies fit here/);
    });
    assert.ok(drawn <= 30, `${drawn} lines drawn for a refusal`);
    assert.ok((await ok(count(strips, 5, [5, 0, 0]))).faces.length === 5 * 30, 'and as many do fit');
    // what meets nothing needs one step for all of it
    const [loose] = await rectangle(core, level(0, 20, 1, 21));
    await ok(copy(core, [loose], moveBy(2, 0, 0)));
    await ok(count(core, 200, [2, 0, 0]));
    assert.equal(core.faces().filter((f) => f.normal[2] > 0.99 && f.outline[0][1] > 19 * FT).length, 201);
});

test('a copied outline with many edges is not looked at again for each of them', async () => {
    const core = await createCore();
    await box(core, 0, 0, 40, 1, 9);
    const points = Array.from({ length: 60 }, (_, i) => {
        const a = (i * Math.PI) / 30,
            r = i % 2 ? 3 : 2.5;
        return ft(5 + r * Math.cos(a), 0, 4.5 + r * Math.sin(a));
    });
    const { faces } = await ok(core.run('line', { points, closed: true }));
    const calls = await callsOf(Object.getPrototypeOf(K.query(new K.Model())), 'classifyPointOnFace', async () => {
        await ok(copy(core, faces, moveBy(7, 0, 0)));
        await ok(count(core, 4, [7, 0, 0]));
    });
    assert.ok(calls < 300, `${calls} points asked for`);
    assert.deepEqual(shape(core), [1, 360, 11]);
});

// ── Circles and arcs ──

test('circles copied along a wall are cut out, also where one lies over a line or over another', async () => {
    const core = await createCore();
    await box(core, 0, 0, 40, 1, 9);
    const { faces } = await ok(
        core.run('circle', { center: ft(3, 0, 5), radius: FT, normal: FRONT, face: faceToward(core, FRONT).id }),
    );
    await ok(copy(core, faces, moveBy(5, 0, 0)));
    await ok(count(core, 4, [5, 0, 0]));
    assert.deepEqual(shape(core), [1, 360, 11]);
    for (const id of core.selected().faces) await ok(core.run('push', { face: id, distance: -FT }));
    assert.deepEqual(shape(core), [1, Number((360 - 4 * Math.PI).toFixed(2)), 11]);

    const crossed = await createCore();
    await box(crossed, 0, 0, 40, 1, 9);
    await ok(crossed.run('line', { points: [ft(8, 0, 0), ft(8, 0, 9)] }));
    const host = inFront(crossed).find((f) => spans([f], 0)[0][0] === 0).id,
        drawn = (await ok(crossed.run('circle', { center: ft(3, 0, 5), radius: FT, normal: FRONT, face: host }))).faces;
    await ok(copy(crossed, drawn, moveBy(5, 0, 0)));
    assert.deepEqual([shape(crossed), crossed.selected().faces.length], [[1, 360, 10], 2], 'two halves');
    await ok(copy(crossed, drawn, moveBy(1, 0, 0)));
    assert.deepEqual([shape(crossed), crossed.selected().faces.length], [[1, 360, 12], 2], 'the overlap and the rest');
});

test('a window with an arch is copied with its arc, and pushed through', async () => {
    const core = await createCore();
    await box(core, 0, 0, 20, 1, 9);
    await ok(core.run('line', { points: [ft(5, 0, 6), ft(5, 0, 3), ft(3, 0, 3), ft(3, 0, 6)] }));
    await ok(core.run('arc', { start: ft(3, 0, 6), end: ft(5, 0, 6), bulge: ft(4, 0, 7) }));
    await ok(copy(core, [inFront(core).at(-1).id], moveBy(6, 0, 0)));
    const [face] = core.selected().faces;
    await ok(core.run('push', { face, distance: -FT }));
    assert.deepEqual(shape(core), [1, Number((180 - 6 - Math.PI / 2).toFixed(2)), 11]);
});

// Limitation: copied-circle-touches-another-shape
test('a circle that would touch another one on a wall is refused, and one beside it in the open is not', async () => {
    const core = await createCore();
    await box(core, 0, 0, 40, 1, 9);
    const { faces } = await ok(
            core.run('circle', { center: ft(3, 0, 5), radius: FT, normal: FRONT, face: faceToward(core, FRONT).id }),
        ),
        before = core.save(),
        refused = await copy(core, faces, moveBy(2, 0, 0));
    assert.match(
        refused.message,
        /^The kernel could not divide the face .* touches no other shape at a single point\.$/,
    );
    assert.deepEqual([refused.ok, core.save()], [false, before]);

    const open = await createCore(),
        disc = (await ok(open.run('circle', { center: ft(3, 0, 0), radius: FT, normal: UP }))).faces;
    await ok(copy(open, disc, moveBy(2, 0, 0)));
    assert.equal(shape(open)[2], 2);
});

test('an ellipse, which no verb draws, lies on a wall twice, and cuts it once the copy is deleted', async () => {
    const core = await createCore();
    await box(core, 0, 0, 20, 1, 9);
    const { faces } = await ok(core.run('circle', { center: ft(3, -5, 5), radius: FT, normal: FRONT })),
        wide = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    await ok(core.run('transform', { entities: faces, matrix: wide }));
    await ok(copy(core, faces, moveBy(0, 5, 0)));
    assert.deepEqual(shape(core), [1, 180, 9]);
    await ok(core.run('erase', { entities: core.selected().faces }));
    const [left] = inFront(core).filter((f) => f.outline.every((p) => Math.abs(p[1]) < 1e-6));
    await ok(core.run('push', { face: left.id, distance: -FT }));
    assert.deepEqual(shape(core).slice(0, 2), [1, Number((180 - 2 * Math.PI).toFixed(2))]);
});

// ── Lines ──

test('a line that divides a face is copied into stairs, and a loose line into the open', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 10, 4));
    await ok(core.run('line', { points: [ft(1, 0, 0), ft(1, 4, 0)] }));
    const line = core.edges().find((e) => feet(e.middle[0]) === 1);
    await ok(copy(core, [line.id], moveBy(1, 0, 0)));
    await ok(count(core, 8, [1, 0, 0]));
    assert.deepEqual([shape(core)[2], core.selected().edges.length, core.selected().faces.length], [10, 8, 0]);
    await ok(copy(core, [line.id], moveBy(0, 0, 3)));
    const [id] = core.selected().edges;
    assert.equal(core.edges().find((e) => e.id === id).wire, true);
    await backAndForth(core);
});

test('a copy brings what was copied and nothing else: no face in a hole, and none between lines', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 6, 6));
    await rectangle(core, level(1, 1, 5, 5));
    const ring = core.faces().find((f) => f.holes.length);
    await ok(copy(core, [ring.id], moveBy(6, 0, 0)));
    assert.deepEqual([shape(core)[2], selectedFaces(core)[0].holes.length], [3, 1]);

    const lines = await createCore();
    await rectangle(lines, level(0, 0, 4, 4));
    const ids = lines.edges().map((e) => e.id);
    await ok(copy(lines, ids, moveBy(4, 0, 0)));
    assert.deepEqual([shape(lines)[2], lines.edges().length, lines.selected().edges.length], [1, 7, 4]);
});

// ── Flat shapes that lie free, beside each other, at a corner or around a solid ──

const normals = (faces) => faces.map((f) => f.normal.map((v) => Math.round(v) + 0).join()).sort();

test('a frame keeps its opening when it is copied or moved with other shapes, and when others go', async () => {
    const holes = (core) => core.faces().map((f) => f.holes.length);
    for (const isCopy of [true, false]) {
        const core = await createCore(),
            ring = await frame(core, 0),
            [sheet] = await rectangle(core, level(8, 0, 9, 1));
        await rectangle(core, level(28, 0, 32, 4)); // the sheet lands on this one
        const r = await core.run('transform', { entities: [ring, sheet], matrix: moveBy(20, 0, 0), copy: isCopy });
        assert.equal(r.ok, true);
        if (isCopy)
            assert.deepEqual(
                selectedFaces(core)
                    .map((f) => f.holes.length)
                    .sort(),
                [0, 1],
            );
        assert.equal(holes(core).filter(Boolean).length, isCopy ? 2 : 1);
        assert.equal(core.faces().length, isCopy ? 5 : 3, 'and no face that nobody made');
        await backAndForth(core);
    }
    const two = await createCore(),
        frames = [await frame(two, 0), await frame(two, 8)];
    await ok(copy(two, frames, moveBy(20, 0, 0)));
    assert.deepEqual([holes(two), two.selected().faces.length], [[1, 1, 1, 1], 2]);

    // workaround 18, in an erase and in a group
    const gone = await createCore();
    await frame(gone, 0);
    const [sheet] = await rectangle(gone, level(8, 0, 9, 1)),
        { edges } = gone.faces().find((f) => f.id === sheet);
    await ok(gone.run('erase', { entities: [sheet, ...edges] }));
    assert.deepEqual(holes(gone), [1]);
    const grouped = await createCore();
    await frame(grouped, 0);
    await ok(grouped.run('makeGroup', { faces: await rectangle(grouped, level(8, 0, 9, 1)) }));
    assert.deepEqual(holes(grouped), [1]);
});

test('copies side by side share their lines and show the side of their original', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    // the front of the box looks along -y, and a rectangle drawn there alone would look along +y
    await ok(copy(core, [faceToward(core, FRONT).id], moveBy(0, -5, 0)));
    const sheet = core.selected().faces;
    await ok(core.run('paint', { faces: sheet, color: RED }));
    await ok(copy(core, sheet, moveBy(4, 0, 0)));
    await ok(count(core, 4, [4, 0, 0]));
    const row = core.faces().filter((f) => f.outline.every((p) => feet(p[1]) === -5));
    assert.deepEqual(normals(row), Array(5).fill('0,-1,0'));
    assert.deepEqual(
        row.map((f) => f.color),
        Array(5).fill(RED),
    );
    assert.equal(new Set(row.flatMap((f) => f.edges)).size, 16, 'five squares in a row');
    await backAndForth(core);
});

test('a copied floor still looks up, and its copies divide one floor where they overlap', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 10, 10));
    const [floor] = core.faces().map((f) => f.id);
    await ok(copy(core, [floor], moveBy(5, 5, 0)));
    assert.deepEqual(normals(core.faces()), Array(3).fill('0,0,1'));
    await ok(core.run('push', { face: core.faces()[1].id, distance: 3 * FT }));
    assert.equal(shape(core)[0], 1);
});

test('a copy that touches a solid at one corner lies beside it, and one in the open stays a face', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 8);
    const top = faceToward(core, UP).id;
    await ok(copy(core, [top], moveBy(4, 4, 0)));
    assert.deepEqual([shape(core), core.selected().faces.length], [[1, 128, 7], 1]);
    await ok(copy(core, [top], moveBy(20, 0, 3)));
    assert.deepEqual(shape(core), [1, 128, 8]);
});

test('ground that is copied around a solid gets a hole for it', async () => {
    const core = await createCore();
    await box(core, 3, 3, 5, 5, 4);
    const ground = await rectangle(core, level(-10, -10, -1, -1));
    await ok(copy(core, ground, moveBy(10, 10, 0)));
    // the bottom of the solid is where the copy lies too, as any face that a copy covers
    const holes = selectedFaces(core).map((f) => f.holes.length);
    assert.deepEqual(
        [shape(core), holes.sort()],
        [
            [1, 16, 8],
            [0, 1],
        ],
    );
});

test('a copy that lands where the same shape is changes nothing, and says so', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 4, 4));
    const before = [core.save(), core.history()],
        r = await copy(core, [core.faces()[0].id], turn(90, 2, 2));
    assert.deepEqual([r.ok, r.message], [true, 'That copy is there already, so nothing changed.']);
    assert.deepEqual([core.save(), core.history()], before);
});

test('a copy that has no size, or that would lie too far away, is refused and changes nothing', async () => {
    const core = await createCore(),
        sheet = await rectangle(core, level(0, 0, 4, 4)),
        before = [core.save(), core.history()];
    for (const matrix of [moveBy(5, 0, 0).with(0, 0), moveBy(1e30, 0, 0)]) {
        const r = await copy(core, sheet, matrix);
        assert.deepEqual([r.ok, r.message !== ''], [false, true]);
        assert.deepEqual([core.save(), core.history()], before);
    }
});

// ── Solids and open shapes ──

test('a copied solid is a solid of its own, also where it touches or overlaps the first', async () => {
    for (const x of [10, 4, 2]) {
        const core = await createCore();
        await box(core, 0, 0, 4, 4, 4);
        await ok(
            copy(
                core,
                core.faces().map((f) => f.id),
                moveBy(x, 0, 0),
            ),
        );
        assert.deepEqual([shape(core), core.selected().faces.length], [[2, 128, 12], 6]);
        await ok(count(core, 5, [x, 0, 0]));
        assert.deepEqual([shape(core), core.selected().faces.length], [[6, 384, 36], 30]);
        await backAndForth(core);
    }
});

test('a copied shape that is open cuts what it crosses, as one that is moved there does', async () => {
    const faces = [];
    for (const isCopy of [true, false]) {
        const core = await createCore();
        await box(core, 0, 0, 4, 4, 4);
        // a lid and a wall at its edge
        const [lid] = await rectangle(core, level(20, 0, 24, 4)),
            [wall] = await rectangle(core, [ft(24, 0, 0), ft(24, 4, 0), ft(24, 4, -3), ft(24, 0, -3)]),
            by = { entities: [lid, wall], matrix: moveBy(-22, 1, 3) };
        await ok(core.run('transform', { ...by, copy: isCopy }));
        if (isCopy) await ok(core.run('erase', { entities: [lid, wall, ...outlines(core, [lid, wall])] }));
        faces.push(shape(core));
    }
    assert.deepEqual(faces[0], faces[1]);
    assert.ok(faces[0][2] > 8, 'faces were divided');
});
const outlines = (core, ids) =>
    core
        .faces()
        .filter((f) => ids.includes(f.id))
        .flatMap((f) => f.edges);

test('two copies of a whole wall with a window give two walls with windows', async () => {
    const core = await createCore();
    await wallWithWindow(core);
    await ok(
        copy(
            core,
            core.faces().map((f) => f.id),
            moveBy(0, 10, 0),
        ),
    );
    await ok(count(core, 2, [0, 10, 0]));
    assert.deepEqual(shape(core), [3, 1080, 21]);
});

// ── Paint and selection ──

test('a copy keeps its paint, and one without paint takes that of the wall', async () => {
    const core = await createCore();
    const window = await wallWithWindow(core),
        wall = core.faces().find((f) => f.holes.length).id,
        colors = () => inFront(core).map((f) => f.color);
    await ok(core.run('paint', { faces: [wall], color: RED }));
    await ok(core.run('paint', { faces: window, color: GREEN }));
    await ok(copy(core, window, moveBy(5, 0, 0)));
    assert.deepEqual(colors(), [GREEN, GREEN]);
    await ok(core.run('paint', { faces: window, color: null }));
    await ok(copy(core, window, moveBy(10, 0, 0)));
    assert.deepEqual(colors(), [null, GREEN, RED]);
    // a solid brings its paint along, and none where it has none
    await ok(
        copy(
            core,
            core.faces().map((f) => f.id),
            moveBy(0, 10, 0),
        ),
    );
    assert.deepEqual(colors(), [null, GREEN, RED, null, GREEN, RED]);
});

test('the copy is selected, so it can be moved on, or made a group', async () => {
    const core = await createCore();
    const sheet = await rectangle(core, level(0, 0, 4, 4));
    await ok(copy(core, sheet, moveBy(10, 0, 0)));
    const { faces } = core.selected();
    assert.equal(faces.length, 1);
    assert.notDeepEqual(faces, sheet);
    await ok(core.run('transform', { entities: faces, matrix: moveBy(0, 10, 0) }));
    assert.deepEqual(
        spans(
            core.faces().filter((f) => faces.includes(f.id)),
            1,
        ),
        [[10, 14]],
    );
    await ok(core.run('makeGroup', { faces }));
    assert.deepEqual(shape(core, 'root', 1)[2], 1);
});

test('a group and a loose shape are copied together, and a count places both', async () => {
    const core = await createCore(),
        group = await boxGroup(core, 0, 0, 1, 1, 1),
        sheet = await rectangle(core, level(3, 0, 4, 1));
    await ok(copy(core, sheet, moveBy(0, 2, 0), { instances: [group] }));
    for (const n of [3, 2]) {
        await ok(count(core, n, [0, 2, 0], { follows: n === 3 ? ['copy'] : ['copy', 'three'], id: 'three' }));
        assert.deepEqual([core.read().instances.length, core.faces().length], [n + 1, n + 1]);
        assert.deepEqual([core.selected().faces.length, core.selected().instances.length], [n, n]);
    }
    await backAndForth(core);
});

// ── In a group, in a stretched one, and by Rotate ──

test('windows are copied inside a group, also in a stretched one, where they keep their distances', async () => {
    for (const stretch of [1, 2]) {
        const core = await createCore(),
            group = await boxGroup(core, 0, 0, 40, 1, 9),
            { definition } = core.read().instances[0];
        const longer = [stretch, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
        if (stretch !== 1) await ok(core.run('transform', { instances: [group], matrix: longer }));
        const window = await rectangle(core, upright(2, 3, 6, 7), group);
        await ok(copy(core, window, moveBy(10, 0, 0), { inside: group }));
        await ok(count(core, 3, [10, 0, 0], { inside: group }));
        assert.deepEqual(
            spans(inFront(core, definition), 0).map(([x]) => x * stretch),
            [2, 12, 22, 32],
        );
        for (const { id } of inFront(core, definition))
            await ok(core.run('push', { face: id, distance: -FT, inside: group }));
        assert.deepEqual(shape(core, definition, 1), [1, 360 - (4 * 16) / stretch, 22]);
        await backAndForth(core);
    }
});

test('a slot turned around the middle of a slab is cut six times', async () => {
    const core = await createCore();
    await box(core, 0, 0, 20, 20, 1);
    const slot = await rectangle(core, level(13, 9.75, 18, 10.25, 1));
    await ok(copy(core, slot, turn(60, 10, 10)));
    const matrices = [1, 2, 3, 4, 5].map((k) => turn(60 * k, 10, 10));
    await ok(core.run('arrayCopies', { matrices, follows: ['copy'] }));
    const slots = core.faces().filter((f) => f.normal[2] > 0.99 && !f.holes.length);
    assert.equal(slots.length, 6);
    for (const { id } of slots) await ok(core.run('push', { face: id, distance: -FT }));
    assert.deepEqual(shape(core), [1, 400 - 6 * 2.5, 30]);
});

// ── A plain move ──

for (const { what, distance, volume } of [
    { what: 'cut out', distance: -1, volume: 348 },
    { what: 'pulled out', distance: 2, volume: 384 },
])
    test(`a loose rectangle that is moved onto a wall divides it, and is ${what}`, async () => {
        const core = await createCore();
        await box(core, 0, 0, 40, 1, 9);
        const loose = await rectangle(core, upright(3, 3, 6, 7, -3));
        await ok(core.run('transform', { entities: loose, matrix: moveBy(0, 3, 0) }));
        assert.deepEqual(shape(core), [1, 360, 7], 'it lies there once');
        assert.deepEqual(core.selected().faces, [], 'nothing was selected before, and nothing is now');
        await ok(core.run('push', { face: inFront(core)[0].id, distance: distance * FT }));
        assert.deepEqual(shape(core), [1, volume, distance < 0 ? 10 : 11]);
        await backAndForth(core);
    });

test('a line that hangs on a loose face follows it onto a wall with that end alone', async () => {
    const hung = async (...ends) => {
        const core = await createCore();
        await box(core, 0, 0, 20, 1, 9);
        const faces = await rectangle(core, upright(3, 3, 6, 7, -3));
        for (const end of ends) await ok(core.run('line', { points: [ft(3, -3, 7), end] }));
        return { core, faces };
    };
    const lines = (core) => core.edges().flatMap((e) => (e.wire ? [[e.start, e.end].map((p) => p.map(feet))] : []));
    const one = await hung(ft(3, -6, 8));
    await ok(one.core.run('transform', { entities: one.faces, matrix: moveBy(0, 3, 0) }));
    assert.deepEqual(
        lines(one.core).map((ends) => ends.sort((a, b) => a[1] - b[1])),
        [
            [
                [3, -6, 8],
                [3, 0, 7],
            ],
        ],
    );
    assert.deepEqual(shape(one.core), [1, 180, 7], 'the wall is divided once');
    await ok(one.core.run('push', { face: inFront(one.core)[0].id, distance: -FT }));
    assert.equal(shape(one.core)[1], 168);
    await backAndForth(one.core);

    // the kernel would make one line of two in a row, as soon as the face between them is taken out
    const two = await hung(ft(1, -3, 9), ft(5, -3, 5)),
        before = two.core.save(),
        r = await two.core.run('transform', { entities: two.faces, matrix: moveBy(0, 3, 0) });
    assert.match(r.message, /^Two lines that go straight on .* Select them too, and move all of it\.$/);
    assert.deepEqual([r.ok, two.core.save()], [false, before]);
});

test('a sheet with too many lines for one undo is refused on a face, and moves freely as a group', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 100, 100));
    await rectangle(core, level(200, 0, 275, 10));
    for (let x = 200.5; x < 275; x += 0.5) await ok(core.run('line', { points: [ft(x, 0, 0), ft(x, 10, 0)] }));
    const entities = core
            .faces()
            .filter((f) => f.outline.every((p) => p[0] > 150 * FT))
            .flatMap((f) => [f.id, ...f.edges]),
        before = [core.save(), core.history()];
    for (const isCopy of [true, false]) {
        const r = await core.run('transform', { entities, matrix: moveBy(-190, 5, 0), copy: isCopy });
        assert.match(r.message, /^That has too many lines to be drawn again on what lies there\. Take a part of it/);
        assert.deepEqual([core.save(), core.history()], before);
    }
});

test('a loose shape that is moved against another one shares its line, and one in the open stays as it was', async () => {
    const core = await createCore();
    await rectangle(core, level(0, 0, 4, 4));
    const [loose] = await rectangle(core, level(10, 0, 14, 4));
    await ok(core.run('transform', { entities: [loose], matrix: moveBy(0, 9, 0) }));
    assert.ok(
        core.faces().some((f) => f.id === loose),
        'the same face',
    );
    await ok(core.run('transform', { entities: [loose], matrix: moveBy(-6, -9, 0) }));
    assert.equal(core.edges().length, 7);
    const after = model(core);
    await ok(core.undo());
    await ok(core.redo());
    assert.deepEqual(model(core), after);
});
