// An edit that is refused part of the way changes nothing: the steps before the refusal are taken back.
// Most tests first show that the same edit with a possible value takes those first steps.
import assert from 'node:assert/strict';
import test from 'node:test';
import { boxGroup, everything, faceToward, FT, ft, ft3, level, moveBy, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

const FLATTEN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];

/**
 * Run an edit that must be refused, and compare the whole document, both step lists, and what undo and redo do next.
 * After a refusal that follows a step in the kernel nothing can be redone, because the kernel would redo that step (D001-5).
 */
async function takenBack(core, edit, message, { endsRedo = false } = {}) {
    const before = everything(core),
        history = core.history();
    const refused = await edit();
    assert.equal(refused.ok, false);
    assert.match(refused.message, message);
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), endsRedo ? { ...history, redo: [] } : history);

    // the steps before the refused edit still go back and forth
    let steps = 0;
    while ((await core.undo()).ok) steps++;
    assert.equal(steps, history.undo.length);
    const empty = core.read();
    assert.deepEqual(
        [empty.definitions.length, empty.definitions[0].counts.edgeCount, empty.instances.length],
        [1, 0, 0],
    );
    for (let i = 0; i < steps; i++) await ok(core.redo());
    assert.deepEqual(everything(core), before);
}

test('refused at the second step: a group moved, then the kernel refuses to flatten a face', async () => {
    const core = await createCore();
    const group = await boxGroup(core, 0, 0, 4, 4, 4);
    const {
        faces: [face],
    } = await ok(core.run('rectangle', { corners: level(10, 0, 14, 4, 2) }));
    const transform = (matrix) => core.run('transform', { instances: [group], entities: [face], matrix });

    const before = core.read();
    await ok(transform(moveBy(0, 0, 1)));
    assert.notDeepEqual(core.read().instances, before.instances);
    assert.notDeepEqual(core.read().definitions[0].bounds, before.definitions[0].bounds);
    await ok(core.undo());
    await takenBack(core, () => transform(FLATTEN), /flattens the selection/);
});

test('refused at the second step: loose edges erased, then their outline makes no face', async () => {
    const core = await createCore();
    const chain = async (points) => ({ points, edges: (await ok(core.run('line', { points }))).edges });
    const flat = await chain([ft(0, 0, 0), ft(4, 0, 0), ft(4, 4, 0), ft(0, 4, 0)]);
    await ok(core.run('closeChain', flat));
    assert.deepEqual([core.faces().length, core.edges().length], [1, 4]);
    await ok(core.undo());
    const bent = await chain([ft(10, 0, 0), ft(14, 0, 0), ft(14, 4, 0), ft(10, 4, 3)]);
    await takenBack(core, () => core.run('closeChain', bent), /not flat/);
});

// Limitation: intersect-needs-an-overlap
test('refused at the third step: a shared group gets a definition of its own, then the kernel refuses to intersect', async () => {
    const core = await createCore();
    const a = await boxGroup(core, 0, 0, 4, 4, 4),
        near = await boxGroup(core, 2, 2, 6, 6, 6),
        far = await boxGroup(core, 20, 0, 24, 4, 4);
    const {
        instances: [copy],
    } = await ok(core.run('transform', { instances: [a], matrix: moveBy(0, 20, 0), copy: true }));
    const intersect = (other) => core.run('boolean', { kind: 'intersect', instance: a, other });

    const { definitions, instances } = core.read();
    await ok(intersect(near));
    assert.equal(core.read().definitions.length, definitions.length + 1);
    assert.notEqual(
        core.read().instances.find((i) => i.id === a).definition,
        instances.find((i) => i.id === a).definition,
    );
    assert.deepEqual(
        [a, copy].map((id) => ft3(volumeOf(core, id)).toFixed(2)),
        ['16.00', '64.00'],
    );
    await ok(core.undo());
    await takenBack(core, () => intersect(far), /do not overlap/);
});

test('refused at the third step: two groups moved, then the kernel refuses to flatten a face', async () => {
    const core = await createCore();
    const groups = [await boxGroup(core, 0, 0, 4, 4, 4), await boxGroup(core, 10, 0, 14, 4, 4)];
    const {
        faces: [face],
    } = await ok(core.run('rectangle', { corners: level(20, 0, 24, 4, 2) }));
    await takenBack(
        core,
        () => core.run('transform', { instances: groups, entities: [face], matrix: FLATTEN }),
        /flattens the selection/,
    );
});

test('refused after a step in the kernel: the walls around a floor are pushed up, and then they reach too far', async () => {
    const core = await createCore();
    const {
        faces: [floor],
    } = await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }));
    await ok(core.run('paint', { faces: [floor], color: '#336699' }));
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    const ring = core.faces().find((f) => f.holes.length).id;
    const push = (distance) => core.run('push', { face: ring, distance });
    await ok(push(9 * FT));
    assert.equal(ft3(core.read().definitions[0].volume).toFixed(2), '297.00');
    await ok(core.undo());
    assert.equal(core.history().redo.length, 1);
    await takenBack(
        core,
        () => push(2e9),
        /^That reaches more than .* What you had undone can no longer be redone\.$/,
        { endsRedo: true },
    );
});

test('refused inside a group, which other copies share', async () => {
    const core = await createCore();
    const a = await boxGroup(core, 0, 0, 4, 4, 4);
    const {
        instances: [inside],
    } = await ok(core.run('transform', { instances: [a], matrix: moveBy(10, 0, 0), copy: true }));
    const { definition } = core.read().instances[0],
        top = faceToward(core, UP, definition).id;
    await takenBack(
        core,
        () => core.run('transform', { instances: [a], entities: [top], matrix: FLATTEN, inside }),
        /flattens the selection/,
    );
});

test('a step that was undone can still be redone after a refusal at a later step', async () => {
    const core = await createCore();
    const a = await boxGroup(core, 0, 0, 4, 4, 4),
        far = await boxGroup(core, 20, 0, 24, 4, 4);
    await ok(core.run('transform', { instances: [a], matrix: moveBy(0, 20, 0), copy: true }));
    const { definition } = core.read().instances[0];
    await ok(core.run('push', { face: faceToward(core, UP, definition).id, distance: FT, inside: a }));
    const pushed = everything(core);
    await ok(core.undo());
    assert.equal((await core.run('boolean', { kind: 'intersect', instance: a, other: far })).ok, false);
    await ok(core.redo());
    assert.deepEqual(everything(core), pushed);
});
