// The volumes the first brief asked for, made by the operations the tools call (ARCH report, Strengths).
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, FT, ft, ft3, level, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** One closed solid without defects, of this many cubic feet to two decimals. `closed` is what the kernel says of each body. */
function solid(core, id, volume, closed = [true]) {
    const d = core.read().definitions.find((x) => x.id === id);
    assert.equal(ft3(d.volume).toFixed(2), volume);
    assert.deepEqual([d.solids, d.closed, d.problems], [1, closed, 0]);
}

test('walls from an offset ring are 297.00 ft³, with a window 289.00 and with a door 278.50', async () => {
    const core = await createCore();
    const [floor] = (await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }))).faces;
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    assert.deepEqual(core.read().definitions[0].counts, { faceCount: 2, edgeCount: 8, vertexCount: 8 });

    const ring = core.faces().find((f) => f.holes.length);
    const pushed = await core.run('push', { face: ring.id, distance: 9 * FT });
    solid(core, 'root', '297.00');
    // the floor inside the ring stays, and no group is made (ADR-0051)
    assert.equal(pushed.message, '');
    assert.deepEqual(core.read().instances, []);
    assert.equal(core.faces().length, 11, 'the ten faces of the walls, and the floor');

    const cut = async (x0, z0, x1, z1) => {
        const [face] = (
            await ok(core.run('rectangle', { corners: [ft(x0, 0, z0), ft(x1, 0, z0), ft(x1, 0, z1), ft(x0, 0, z1)] }))
        ).faces;
        await ok(core.run('push', { face, distance: -0.5 * FT }));
    };
    await cut(4, 3, 8, 7);
    solid(core, 'root', '289.00');
    await cut(12, 0, 15, 7);
    solid(core, 'root', '278.50', [false]); // in the door, the floor has an edge with nothing beyond it
});

test('a group cut by another leaves 280.00 ft³', async () => {
    const core = await createCore();
    const small = await boxGroup(core, 6, 2, 10, 6, 8),
        big = await boxGroup(core, 0, 0, 8, 8, 5);
    const placed = () => core.read().instances.map((i) => [i.id, i.definition]);
    for (const [id, definition] of placed()) solid(core, definition, id === big ? '320.00' : '128.00');
    await ok(core.run('boolean', { kind: 'subtract', instance: big, other: small }));
    assert.deepEqual(
        placed().map(([id]) => id),
        [big],
    );
    solid(core, placed()[0][1], '280.00');
});

test('a profile along the closed outline of a roof makes 44.00 ft³', async () => {
    const core = await createCore();
    const [roof] = (await ok(core.run('rectangle', { corners: level(0, 0, 12, 8) }))).faces;
    const drawn = await ok(
        core.run('line', { points: [ft(6, 0, 0), ft(6, 0, 1), ft(6, -1, 1), ft(6, -1, 0)], closed: true }),
    );
    assert.equal(drawn.faces.length, 1);
    // read after the profile is drawn, because that splits the edge the profile stands on
    const path = core.faces().find((f) => f.id === roof).edges;
    assert.equal(path.length, 5);
    await ok(core.run('followMe', { path, profile: drawn.faces[0] }));
    assert.deepEqual(core.read().instances, []);
    solid(core, 'root', '44.00', [false, true]); // the roof is flat, and the solid is not joined to it
});

test('a push the other way takes a box from 48.00 to 32.00 ft³', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 3);
    const top = core.faces().find((f) => f.normal[2] > 0.9);
    await ok(core.run('push', { face: top.id, distance: -FT }));
    solid(core, 'root', '32.00');
});
