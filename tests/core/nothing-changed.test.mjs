// An edit that the kernel accepts, and that changes nothing, leaves no step to undo (D001-9).
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, faceToward, FT, ft, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const SQUARE = level(0, 0, 4, 4);
const AROUND = [...SQUARE, SQUARE[0]];

/** Every step so far can be undone and made again, so the kernel's own list holds the same steps. */
async function undoesAndRedoesAll(core) {
    const { undo } = core.history(),
        end = everything(core);
    for (const label of [...undo].reverse()) assert.equal((await core.undo()).message, `Undo: ${label}`);
    assert.equal(everything(core).definitions[0].edges.length, 0, 'the model is empty again');
    for (const label of undo) assert.equal((await core.redo()).message, `Redo: ${label}`);
    assert.deepEqual(everything(core), end);
}

/**
 * What is drawn twice: how to draw it, and what the second time says.
 * @type {Record<string, [Record<string, any>, string]>}
 */
const TWICE = {
    line: [{ points: [ft(0, 0, 0), ft(4, 0, 0)] }, 'That line is there already, so nothing changed.'],
    rectangle: [{ corners: SQUARE }, 'That rectangle is there already, so nothing changed.'],
    arc: [
        { start: ft(0, 0, 0), end: ft(4, 0, 0), bulge: ft(2, 1, 0) },
        'That arc is there already, so nothing changed.',
    ],
    circle: [{ center: ft(0, 0, 0), radius: FT, normal: UP }, 'That circle is there already, so nothing changed.'],
};
for (const [op, [args, message]] of Object.entries(TWICE)) {
    test(`${op}, drawn again over itself, adds no step`, async () => {
        const core = await createCore();
        await ok(core.run(op, args));
        const before = everything(core);
        for (let i = 0; i < 3; i++) assert.equal((await core.run(op, args)).message, message);
        assert.deepEqual(everything(core), before);
        assert.equal(core.history().undo.length, 1);
        await ok(core.run('line', { points: [ft(9, 0, 0), ft(9, 4, 0)] }));
        await undoesAndRedoesAll(core);
    });
}

test('a rectangle over the top of a box, and lines over its edges, add no step', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const before = everything(core),
        history = core.history();
    await ok(core.run('rectangle', { corners: level(0, 0, 4, 4, 4) }));
    const { edges } = await ok(core.run('line', { points: [ft(4, 0, 4), ft(0, 0, 4)] }));
    assert.equal(edges.length, 1, 'the edge that was there, so that a chain can go on from it');
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), history);
    await undoesAndRedoesAll(core);
});

test('a circle drawn again on a face of a box adds no step, and one around a round opening still closes it', async () => {
    const core = await createCore();
    await box(core, 0, 0, 8, 8, 1);
    const circle = { center: ft(4, 4, 1), radius: FT, normal: UP };
    const [disk] = (await ok(core.run('circle', { ...circle, face: faceToward(core, UP).id }))).faces;
    const before = everything(core),
        history = core.history();
    for (const face of [disk, undefined])
        assert.equal((await core.run('circle', { ...circle, face })).message, TWICE.circle[1]);
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), history);
    await undoesAndRedoesAll(core);
    await ok(core.run('push', { face: disk, distance: -FT }));
    const { faces } = await ok(core.run('circle', circle));
    assert.deepEqual([faces.length, core.read().instances], [1, []]);
});

test('a push that only moves corners is a step, though the kernel names nothing that it changed', async () => {
    const core = await createCore();
    // a tray of four walls without its bottom: a push of its top stretches them
    await ok(core.run('rectangle', { corners: SQUARE }));
    const face = core.faces()[0].id,
        height = () => Math.max(...core.faces().flatMap((f) => f.outline.map((p) => Math.abs(p[2])))) / FT;
    await ok(core.run('push', { face, distance: 3 * FT }));
    const below = core.faces().filter((f) => f.outline.every((p) => p[2] === 0));
    await ok(core.run('erase', { entities: below.map((f) => f.id) }));
    for (const feet of [4, 5]) {
        await ok(core.run('push', { face, distance: FT }));
        assert.equal(Math.round(height() * 1e6) / 1e6, feet);
    }
    assert.deepEqual(core.history().undo, ['Rectangle', 'Push/Pull', 'Erase', 'Push/Pull', 'Push/Pull']);
    await undoesAndRedoesAll(core);
});

test('a line over part of an edge divides it, and that is a step', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: SQUARE }));
    await ok(core.run('line', { points: [ft(0, 0, 0), ft(2, 0, 0)] }));
    assert.equal(core.edges().length, 5);
    assert.deepEqual(core.history().undo, ['Rectangle', 'Line']);
});

test('after an undo, a line that changes nothing ends what could be redone, and says so', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: SQUARE }));
    await ok(core.run('line', { points: [ft(0, 0, 0), ft(4, 4, 0)] }));
    await ok(core.undo());
    const before = everything(core);
    assert.equal(
        (await core.run('line', { points: AROUND.slice(0, 2) })).message,
        'That line is there already, so nothing changed. What you had undone can no longer be redone.',
    );
    assert.deepEqual(core.history(), { undo: ['Rectangle'], redo: [] });
    assert.deepEqual(everything(core), before);
    await undoesAndRedoesAll(core);
});

/** What the Line tool does when its chain comes back to the first point and no face was made. */
async function drawAround(core, points, inside) {
    const edges = [];
    for (const [i, p] of points.slice(1).entries())
        edges.push(...(await ok(core.run('line', { points: [points[i], p], inside }))).edges);
    return core.run('closeChain', { points: points.slice(0, -1), edges, inside });
}
test('lines around a face that is there make no second face, also when they divide its edges', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: SQUARE }));
    const before = everything(core);
    assert.equal((await drawAround(core, AROUND)).message, 'That face is there already.');
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history().undo, ['Rectangle']);
    await ok(drawAround(core, [SQUARE[0], ft(2, 0, 0), ...SQUARE.slice(1), SQUARE[0]]));
    assert.deepEqual(core.read().instances, []);
    assert.equal(core.faces().length, 1);
    assert.deepEqual(core.history().undo, ['Rectangle', 'Line']);
});

test('lines around an opening still close it', async () => {
    const core = await createCore();
    await box(core, 0, 0, 8, 8, 1);
    const [hole] = (await ok(core.run('rectangle', { corners: level(2, 2, 6, 6, 1) }))).faces;
    await ok(core.run('push', { face: hole, distance: -FT }));
    const rim = level(2, 2, 6, 6, 1);
    const before = core.faces().length,
        { faces } = await ok(drawAround(core, [...rim, rim[0]]));
    assert.equal(faces.length, 1);
    assert.deepEqual([core.faces().length, core.read().instances], [before + 1, []]);
});

test('an outline that only touches a box at a corner makes its face, without a group or a word', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const outline = level(4, 4, 8, 8);
    const drawn = await drawAround(core, [...outline, outline[0]]);
    assert.deepEqual([drawn.ok, drawn.message, drawn.value.faces.length], [true, '', 1]);
    const [root, ...groups] = core.read().definitions;
    assert.deepEqual(groups, []);
    assert.deepEqual([root.counts.faceCount, root.counts.edgeCount, root.solids, root.problems], [7, 16, 1, 0]);
    await undoesAndRedoesAll(core);
});

test('such an outline, drawn while a moved group is edited, stays where it was drawn', async () => {
    const core = await createCore();
    const inside = await boxGroup(core, 0, 0, 4, 4, 4);
    await ok(core.run('transform', { instances: [inside], matrix: moveBy(10, 0, 2) }));
    const outline = level(14, 4, 18, 8, 2);
    const { faces } = await ok(drawAround(core, [...outline, outline[0]], inside));
    const [{ definition, matrix }, ...others] = core.read().instances;
    assert.deepEqual(others, []);
    const face = core.faces(definition).find((f) => f.id === faces[0]);
    const drawn = face.outline.map((p) => p.map((c, k) => Number((c + matrix[12 + k]).toFixed(6)))).sort();
    assert.deepEqual(drawn, outline.map((p) => p.map((c) => Number(c.toFixed(6)))).sort());
});

// kind, the second box beside the first one of 4 feet, and what the refusal says after "Nothing changed: "
const COMBINED = /** @type {[string, [number, number, number, number, number], string][]} */ ([
    ['subtract', [10, 0, 14, 4, 4], '“Group 2” cuts nothing out of “Group”, because they do not overlap.'],
    ['subtract', [4, 0, 8, 4, 4], '“Group 2” cuts nothing out of “Group”, because they do not overlap.'],
    ['unite', [1, 1, 3, 3, 3], '“Group 2” adds nothing to “Group”, because it lies inside it.'],
    ['intersect', [-1, -1, 5, 5, 5], '“Group” lies inside “Group 2”, so they share all of it.'],
]);
for (const [kind, second, why] of COMBINED) {
    test(`${kind} with a group at ${second} is refused, and keeps both groups`, async () => {
        const core = await createCore();
        const instance = await boxGroup(core, 0, 0, 4, 4, 4),
            other = await boxGroup(core, ...second);
        const before = everything(core),
            history = core.history();
        assert.deepEqual(await core.run('boolean', { kind, instance, other }), {
            ok: false,
            message: `Nothing changed: ${why}`,
        });
        assert.deepEqual(everything(core), before);
        assert.deepEqual(core.history(), history);
        // the group is as good as before: what overlaps still cuts it
        const third = await boxGroup(core, 2, 2, 6, 6, 6);
        await ok(core.run('boolean', { kind: 'subtract', instance, other: third }));
        await undoesAndRedoesAll(core);
    });
}

test('exploding a group that lies inside the model is refused, and keeps the group', async () => {
    const core = await createCore();
    const instance = await boxGroup(core, 1, 1, 2, 2, 1);
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(0, 0, 1) }));
    await box(core, 0, 0, 4, 4, 4);
    const before = everything(core),
        history = core.history();
    assert.deepEqual(await core.run('explode', { instance }), {
        ok: false,
        message: 'Nothing changed: “Group” lies inside the model, so it adds nothing to it.',
    });
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), history);
    await ok(core.run('transform', { instances: [instance], matrix: moveBy(0, 0, 2.5) }));
    await ok(core.run('explode', { instance }));
    assert.deepEqual(core.read().instances, []);
});

test('a refused subtraction from a copy leaves it a copy', async () => {
    const core = await createCore();
    const instance = await boxGroup(core, 0, 0, 4, 4, 4);
    const {
        instances: [other],
    } = await ok(core.run('transform', { instances: [instance], matrix: moveBy(10, 0, 0), copy: true }));
    const before = everything(core);
    assert.equal(
        (await core.run('boolean', { kind: 'subtract', instance, other })).message,
        'Nothing changed: “Group” cuts nothing out of “Group”, because they do not overlap.',
    );
    assert.deepEqual(everything(core), before);
});

test('inside a group, a line over an edge adds no step, and the group can be edited and undone', async () => {
    const core = await createCore();
    const inside = await boxGroup(core, 0, 0, 4, 4, 4),
        { definition } = core.read().instances[0],
        history = core.history();
    for (let i = 0; i < 60; i++) await ok(core.run('line', { points: AROUND.slice(0, 2), inside }));
    assert.deepEqual(core.history(), history, 'the short history of a group in the kernel keeps its steps too');
    await ok(core.run('push', { face: faceToward(core, UP, definition).id, distance: FT, inside }));
    await undoesAndRedoesAll(core);
});
