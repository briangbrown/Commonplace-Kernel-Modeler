// The geometry of a definition is kept as long as the document, undo or redo can name it, and no longer (D003).
import assert from 'node:assert/strict';
import test from 'node:test';
import { K } from '../../src/packages.ts';
import { box, boxGroup, faceToward, ft, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** The ids of the definitions that the document has. */
const own = (core) =>
    core
        .read()
        .definitions.map((d) => d.id)
        .sort();
const undoAll = async (core) => {
    while (core.history().undo.length) await ok(core.undo());
};
const line = (core) => core.run('line', { points: [ft(9, 9, 0), ft(9, 8, 0)] });

test('a group that was undone is kept until it can no longer be redone', async () => {
    const core = await createCore();
    await boxGroup(core, 0, 0, 4, 4, 4);
    const both = own(core);
    assert.equal(both.length, 2);
    assert.deepEqual(core.kept(), both);
    await undoAll(core);
    assert.deepEqual([own(core), core.kept()], [['root'], both], 'redo can still bring it back');
    while (core.history().redo.length) await ok(core.redo());
    assert.deepEqual([own(core), core.kept()], [both, both]);
    await undoAll(core);
    await ok(line(core));
    assert.deepEqual([core.history().redo, core.kept()], [[], ['root']]);
});

test('a correction takes the place of the definition that it corrects, and a refused edit leaves none', async () => {
    const core = await createCore();
    await ok(core.run('rectangle', { corners: level(0, 0, 2, 2) }));
    const entities = core.faces().map((f) => f.id),
        copy = (x, options) => core.run('transform', { entities, matrix: moveBy(x, 0, 0), copy: true, ...options });
    await ok(copy(5));
    for (const x of [6, 7, 8]) {
        await ok(copy(x, { correct: true }));
        assert.deepEqual([core.kept().length, core.kept()], [2, own(core)], `corrected to ${x}`);
    }
    // a group without a height cannot be opened again: that is found out once the copy was made
    const flat = moveBy(0, 0, 0).with(10, 0),
        before = core.kept();
    for (const options of [{}, { correct: true }]) {
        assert.equal((await copy(0, { matrix: flat, ...options })).ok, false);
        assert.deepEqual([core.kept(), own(core)], [before, before]);
    }
    // this one is refused after its kernel step, which ends the redo of the copy: so the copy is made again, as a new definition
    const [{ id: face }] = core.faces();
    assert.equal((await core.run('push', { face, distance: 2e9, correct: true })).ok, false);
    assert.deepEqual([core.kept().length, core.kept()], [2, own(core)]);
    assert.notDeepEqual(core.kept(), before);
});

/** A box, and then a group of its own beside it. Resolves to the top of the box. */
async function boxAndGroup(core) {
    await box(core, 0, 0, 4, 4, 4);
    const top = faceToward(core, UP).id,
        { faces } = await ok(core.run('rectangle', { corners: level(10, 0, 14, 4) }));
    await ok(core.run('makeGroup', { faces }));
    return top;
}

test('a step that cannot be made again after a refused correction leaves no definition', async () => {
    let refuses = false;
    const offset = async (model, operands, options) => {
        refuses ||= operands.distance > 1e9;
        return K.offset(model, operands, options);
    };
    const erase = async (model, operands) =>
        refuses
            ? { ok: false, error: { code: 'cannot-build', message: 'Not again.' }, notices: [] }
            : K.erase(model, operands);
    const core = await createCore({ kernel: { ...K, offset, erase } }),
        face = await boxAndGroup(core);
    assert.equal(core.kept().length, 2);
    await assert.rejects(core.run('push', { face, distance: 2e9, correct: true }), /^Error: Not again/); // it is reported
    assert.ok(refuses);
    assert.deepEqual([core.kept(), own(core)], [['root'], ['root']]);
});

test('a step that the kernel cannot make again, or a correction that it cannot take back, leaves no definition behind', async () => {
    let broken = false;
    const walks = (/** @type {'undo' | 'redo'} */ way) => (model) => !broken && K[way](model);
    const offset = (model, operands, options) => {
        broken ||= operands.distance > 1e9;
        return K.offset(model, operands, options);
    };
    const kernel = { ...K, undo: walks('undo'), redo: walks('redo'), offset };
    const undone = await createCore({ kernel });
    await boxGroup(undone, 0, 0, 4, 4, 4);
    await ok(undone.undo());
    assert.equal(undone.kept().length, 2);
    broken = true;
    await undone.redo();
    assert.deepEqual([undone.history(), undone.kept()], [{ undo: [], redo: [] }, ['root']]);

    broken = false;
    const corrected = await createCore({ kernel });
    const face = await boxAndGroup(corrected),
        group = own(corrected).find((id) => id !== 'root');
    await corrected.run('push', { face, distance: 2e9, correct: true }).catch(() => {});
    assert.deepEqual([corrected.history(), corrected.kept()], [{ undo: [], redo: [] }, own(corrected)]);
    assert.ok(!corrected.kept().includes(group), 'the group that the correction replaced is gone');
});

test('the document before New keeps its geometry, though a file brings the same ids again', async () => {
    const core = await createCore();
    await boxGroup(core, 0, 0, 4, 4, 4);
    const saved = core.save(),
        both = own(core);
    await ok(core.run('new'));
    assert.deepEqual([own(core), core.kept()], [['root'], ['root']]);
    await ok(core.open(saved));
    assert.deepEqual(own(core), both, 'the file brings the ids that the first document has');
    const [{ id }] = core.read().instances;
    await ok(core.run('transform', { instances: [id], matrix: moveBy(1, 0, 0) }));
    await box(core, 20, 0, 24, 4, 4);
    while (core.history().undo.at(-1) !== 'New') await ok(core.undo());
    await ok(core.undo());
    assert.deepEqual([own(core), core.save()], [both, saved]);
});
