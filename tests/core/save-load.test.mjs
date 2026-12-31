// A document that is saved and opened again is the same model.
import assert from 'node:assert/strict';
import test from 'node:test';
import { boxGroup, everything, faceToward, FT, ft3, model, moveBy, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

test('the sample, edited, is the same model after a save and a load in another session', async () => {
    const core = await createCore();
    await ok(core.openSample());
    // paint on one wall, a moved group, a group stretched on two axes, a copy of its own, and a group that is gone
    await ok(core.run('paint', { faces: [faceToward(core, [0, -1, 0]).id], color: '#336699' }));
    const named = (name) => core.read().instances.find((i) => i.name === name).id;
    await ok(core.run('transform', { instances: [named('Post')], matrix: moveBy(0.5, 0, 0) }));
    await ok(
        core.run('transform', {
            instances: [named('Porch deck')],
            matrix: [1.5, 0, 0, 0, 0, 1.25, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        }),
    );
    const {
        instances: [copy],
    } = await ok(core.run('transform', { instances: [named('Porch roof')], matrix: moveBy(0, -10, 0), copy: true }));
    await ok(core.run('makeUnique', { instance: copy }));
    await ok(core.run('erase', { instances: [named('Floor')] }));

    const saved = core.save(),
        was = model(core),
        other = await createCore();
    assert.equal(was.placed.length, 8);
    assert.ok([was.root, ...was.placed].every((d) => d.volume > 0 && d.problems === 0));
    assert.ok(was.root.faces.some((f) => f.includes('#336699')));
    await ok(other.open(saved));
    assert.deepEqual(model(other), was);
    // and once more from what was read, so nothing is lost in small steps
    await ok(core.open(other.save()));
    assert.deepEqual(model(core), was);
});

test('copies still share one definition after a load, and an opened model can be edited', async () => {
    const core = await createCore(),
        other = await createCore();
    const first = await boxGroup(core, 0, 0, 4, 4, 4);
    await ok(core.run('transform', { instances: [first], matrix: moveBy(10, 0, 0), copy: true }));
    await ok(other.open(core.save()));
    const [a, b] = other.read().instances;
    assert.equal(a.definition, b.definition);
    await ok(other.run('push', { face: faceToward(other, UP, a.definition).id, distance: FT, inside: b.id }));
    assert.deepEqual(
        model(other).placed.map((d) => (d.volume / FT ** 3).toFixed(2)),
        ['80.00', '80.00'],
    );
});

test('a group made unique no longer changes with the other copy', async () => {
    const core = await createCore();
    const first = await boxGroup(core, 0, 0, 4, 4, 4);
    const {
        instances: [second],
    } = await ok(core.run('transform', { instances: [first], matrix: moveBy(10, 0, 0), copy: true }));
    await ok(core.run('makeUnique', { instance: second }));
    const { definition } = core.read().instances.find((i) => i.id === second);
    await ok(core.run('push', { face: faceToward(core, UP, definition).id, distance: FT, inside: second }));
    assert.deepEqual(
        [first, second].map((id) => ft3(volumeOf(core, id)).toFixed(2)),
        ['64.00', '80.00'],
    );
});

test('opening is one step, which undo takes back', async () => {
    const core = await createCore(),
        other = await createCore();
    await boxGroup(core, 0, 0, 4, 4, 4);
    await ok(other.openSample());
    const before = everything(core),
        steps = core.history().undo.length;
    await ok(core.open(other.save()));
    assert.equal(core.history().undo.length, steps + 1);
    assert.deepEqual(model(core), model(other));
    await ok(core.undo());
    assert.deepEqual(everything(core), before);
    await ok(core.redo());
    assert.deepEqual(model(core), model(other));
});

test('a file that is not a Plumbline document is refused and changes nothing', async () => {
    const core = await createCore();
    await boxGroup(core, 0, 0, 4, 4, 4);
    const before = everything(core),
        history = core.history();
    const other = JSON.parse(core.save());
    for (const data of [null, 7, {}, { ...other, app: 'other' }]) {
        assert.deepEqual(await core.open(JSON.stringify(data)), {
            ok: false,
            message: 'This is not a Plumbline file.',
        });
    }
    for (const data of [
        { app: 'plumbline' },
        { ...other, root: {} },
        { ...other, root: { ...other.root, mesh: {} } },
    ]) {
        const damaged = await core.open(JSON.stringify(data));
        assert.equal(damaged.ok, false);
        assert.match(damaged.message, /damaged.* Try another copy of it\./);
    }
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), history);
});
