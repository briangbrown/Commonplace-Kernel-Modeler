// Explode: the solid of a group goes into the model, with its paint.
import assert from 'node:assert/strict';
import test from 'node:test';
import { boxGroup, ft, level, moveBy, ok } from './helpers.mjs';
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

test('a point that erased lines left behind does not stop Explode', async () => {
    const core = await createCore();
    const groups = [await boxGroup(core, 10, 10, 12, 13, 1), await boxGroup(core, 20, 10, 22, 13, 1)];
    // an upright face that crosses the side of a floor leaves a point when both are erased
    await ok(core.run('line', { points: level(-8, -5, 0, 5), closed: true }));
    await ok(core.run('line', { points: [ft(-1, 0, -1), ft(1, 0, -1), ft(1, 0, 1), ft(-1, 0, 1)], closed: true }));
    await ok(core.run('erase', { entities: [...core.faces(), ...core.edges()].map((e) => e.id) }));
    const { counts } = core.read().definitions.find((d) => d.id === 'root');
    assert.deepEqual(
        [counts.faceCount, counts.edgeCount, counts.vertexCount],
        [0, 0, 1],
        'nothing is seen, but a point is there',
    );
    const before = core.save();
    for (const instance of groups) await ok(core.run('explode', { instance }));
    assert.deepEqual(closed(core), [true, true]);
    for (const _ of groups) await ok(core.undo());
    assert.equal(core.save(), before);
});
