// Explode: the solid of a group goes into the model, with its paint. And what could stop it: points that nobody sees.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { frozen } from '../fixtures/index.mjs';
import { box, boxGroup, FT, ft, ft3, level, moveBy, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

const RED = '#ff0000',
    GREEN = '#00ff00';

/** How many loose faces have each paint. */
function paint(core) {
    const count = {};
    for (const { color } of core.faces()) count[color ?? 'none'] = (count[color ?? 'none'] ?? 0) + 1;
    return count;
}
const closed = (core) => core.read().definitions.find((d) => d.id === 'root').closed;

test('an exploded group keeps its paint, and changes no paint of the model', async () => {
    const core = await createCore(),
        groups = [];
    for (const [x0, x1, color] of /** @type {[number, number, string][]} */ ([
        [0, 4, RED],
        [10, 14, GREEN],
        [20, 24, ''],
        [4, 6, GREEN], // against the red one, so that four faces of each become one
    ])) {
        const instance = await boxGroup(core, x0, 0, x1, 4, 4);
        if (color) await ok(core.run('paint', { instances: [instance], color }));
        groups.push(instance);
    }
    const counts = [];
    for (const instance of groups) {
        await ok(core.run('explode', { instance }));
        counts.push(paint(core));
    }
    assert.deepEqual(counts, [
        { [RED]: 6 },
        { [RED]: 6, [GREEN]: 6 },
        { [RED]: 6, [GREEN]: 6, none: 6 },
        { [RED]: 5, [GREEN]: 7, none: 6 }, // what both have keeps the paint of the model
    ]);
    for (const count of counts.slice(0, -1).reverse()) {
        await ok(core.undo());
        assert.deepEqual(paint(core), count);
    }
});

test('each copy of a group keeps the paint of the group when all are exploded, and takes none of the model', async () => {
    const painted = await createCore(),
        plain = await createCore();
    for (const core of [painted, plain]) {
        const first = await boxGroup(core, 0, 0, 2, 3, 1);
        if (core === painted) await ok(core.run('paint', { instances: [first], color: RED }));
        for (const x of [5, 10, 15])
            await ok(core.run('transform', { instances: [first], matrix: moveBy(x, 0, 0), copy: true }));
    }
    for (const { id } of painted.read().instances) await ok(painted.run('explode', { instance: id }));
    assert.deepEqual(paint(painted), { [RED]: 24 });
    for (const { id } of plain.read().instances) {
        await ok(plain.run('explode', { instance: id }));
        assert.equal(paint(plain).none, 6);
        // the faces of the next copy can have the ids of these
        await ok(plain.run('paint', { faces: plain.faces().map((f) => f.id), color: GREEN }));
    }
});

/** Draws a floor and an upright face that goes through its side, and answers the ids of their faces and lines. */
async function crossing(core) {
    const before = new Set([...core.faces(), ...core.edges()].map((e) => e.id));
    await ok(core.run('line', { points: level(-8, -5, 0, 5), closed: true }));
    await ok(core.run('line', { points: [ft(-1, 0, -1), ft(1, 0, -1), ft(1, 0, 1), ft(-1, 0, 1)], closed: true }));
    return [...core.faces(), ...core.edges()].map((e) => e.id).filter((id) => !before.has(id));
}
/** How many corners each definition has, and how many points that no line reaches. */
const points = (core) => core.read().definitions.map((d) => [d.counts.vertexCount, d.loosePoints]);

test('erasing faces that go through each other leaves no point that nobody sees, and a group beside them gets none', async () => {
    const core = await createCore();
    await box(core, 10, 10, 12, 13, 1);
    const faces = core.faces().map((f) => f.id),
        entities = await crossing(core),
        drawn = core.save();
    const { instance } = await ok(core.run('makeGroup', { faces }));
    assert.deepEqual(points(core)[1], [8, 0], 'the box in its group');
    const grouped = core.save();
    await ok(core.run('erase', { entities }));
    assert.deepEqual(points(core), [
        [0, 0],
        [8, 0],
    ]);
    const erased = core.save();
    await ok(core.run('explode', { instance }));
    assert.deepEqual(closed(core), [true]);
    for (const text of [erased, grouped, drawn]) {
        await ok(core.undo());
        assert.equal(core.save(), text);
    }
    for (const text of [grouped, erased]) {
        await ok(core.redo());
        assert.equal(core.save(), text);
    }
});

test('a group made of faces that go through each other leaves no point in the model', async () => {
    const core = await createCore();
    const edges = new Set((await crossing(core)).filter((id) => core.edges().some((e) => e.id === id)));
    await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id), edges: [...edges] }));
    assert.deepEqual(points(core), [
        [0, 0],
        [10, 0],
    ]);
});

test('a group of release 0.1.0 that holds a point that nobody sees can be exploded, into a model that holds one', async () => {
    const core = await createCore(),
        file = frozen.find((f) => f.name === 'unseen-points.json');
    await ok(core.open(readFileSync(file.path, 'utf8')));
    assert.deepEqual(points(core), [
        [1, 1],
        [9, 1],
    ]);
    const opened = core.save(),
        groups = core.read().instances.map((i) => i.id);
    for (const instance of groups) await ok(core.run('explode', { instance }));
    assert.deepEqual(closed(core), [true, true]);
    assert.deepEqual(points(core)[0], [16, 0]);
    for (const _ of groups) await ok(core.undo());
    assert.equal(core.save(), opened);
});

test('a refused Explode leaves what can be redone, also in a model that holds a point that nobody sees', async () => {
    const core = await createCore(),
        file = frozen.find((f) => f.name === 'unseen-points.json');
    await ok(core.open(readFileSync(file.path, 'utf8')));
    for (const x of [20, 30]) await ok(core.run('line', { points: level(x, 0, x + 5, 5), closed: true }));
    await ok(core.undo());
    const before = core.save(),
        history = core.history(),
        r = await core.run('explode', { instance: core.read().instances[0].id });
    assert.match(r.message, /^Explode unites the group with the model, and the model holds no closed solid for that\./);
    assert.equal(core.save(), before);
    assert.deepEqual(core.history(), history);
    await ok(core.redo());
});

test('lines that lie elsewhere stay when solids are united, cut, or pushed through', async () => {
    // the kernel removes every line without a face from a model that has no open face (workaround 22)
    const loose = (core, id) => core.edges(id).filter((e) => e.wire).length,
        drawn = (core) => core.run('line', { points: [ft(30, 0, 0), ft(34, 0, 0), ft(34, 4, 0)], closed: false });
    for (const way of ['explode', 'unite', 'subtract']) {
        const core = await createCore(),
            other = await boxGroup(core, 3, 1, 6, 3, 2);
        await box(core, 0, 0, 4, 4, 4);
        await ok(drawn(core));
        if (way === 'explode') {
            await ok(core.run('explode', { instance: other }));
            assert.equal(loose(core), 2, way);
            continue;
        }
        const entities = { faces: core.faces().map((f) => f.id), edges: core.edges().map((e) => e.id) },
            { instance } = await ok(core.run('makeGroup', entities));
        await ok(core.run('boolean', { kind: way, instance, other }));
        const { definition } = core.read().instances.find((i) => i.id === instance);
        assert.equal(loose(core, definition), 2, way);
    }
    // a door that is wider than the step behind the wall is cut out as a solid of its own
    const core = await createCore();
    await box(core, 0, 0, 20, 1, 9);
    await box(core, 5, 1, 8, 2, 3);
    await ok(drawn(core));
    await ok(core.run('rectangle', { corners: [ft(4, 0, 0), ft(9, 0, 0), ft(9, 0, 7), ft(4, 0, 7)] }));
    const door = core
        .faces()
        .find((f) => f.outline.length === 4 && f.outline.every((p) => p[0] > 3.9 * FT && p[1] === 0));
    await ok(core.run('push', { face: door.id, distance: -FT }));
    assert.deepEqual([ft3(core.read().definitions[0].volume).toFixed(2), loose(core)], ['154.00', 2]);
});
