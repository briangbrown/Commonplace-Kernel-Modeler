// A group that holds nothing can be neither seen nor clicked. Leaving one removes it with its copies (D001-11, BUG-22).
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, ft, level, model, moveBy, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

const REDO_LOST = 'What you had undone can no longer be redone.';

/** A group with a copy, a second group, and a loose solid. `empty()` erases all that is in the first. */
async function furnished() {
    const core = await createCore();
    const group = await boxGroup(core, 0, 0, 4, 4, 4),
        other = await boxGroup(core, 10, 0, 14, 4, 4);
    await box(core, 20, 0, 24, 4, 4);
    const {
        instances: [copy],
    } = await ok(core.run('transform', { instances: [group], matrix: moveBy(0, 40, 0), copy: true }));
    const { definition } = core.read().instances.find((i) => i.id === group);
    const empty = () =>
        core.run('erase', {
            entities: [...core.faces(definition), ...core.edges(definition)].map((e) => e.id),
            inside: group,
        });
    return { core, group, other, copy, empty };
}
const placed = (core) => core.read().instances.map((i) => i.id);

test('leaving an emptied group removes it and its copies in one step, and undo leads back into it', async () => {
    const { core, group, other, empty } = await furnished();
    const before = everything(core),
        { undo } = core.history();
    await ok(empty());
    const emptied = everything(core);
    const left = await core.run('removeIfEmpty', { instance: group });
    assert.deepEqual([left.ok, left.message], [true, '“Group” was empty, so its 2 copies were removed.']);
    assert.deepEqual([placed(core), core.edited()], [[other], null]);
    assert.deepEqual(core.history().undo, [...undo, 'Erase', 'Remove empty group']);

    assert.equal((await core.undo()).message, 'Undo: Remove empty group');
    assert.deepEqual([everything(core), core.edited()], [emptied, group]);
    await ok(core.undo());
    assert.deepEqual(
        [everything(core), core.edited()],
        [before, group],
        'what was erased is back, in the edited group',
    );
    await ok(core.redo());
    await ok(core.redo());
    assert.deepEqual([placed(core), core.edited()], [[other], null]);
});

test('leaving a group that holds something, if only a line, does nothing and says nothing', async () => {
    const { core, group, empty } = await furnished();
    for (const prepare of [
        () => ({ ok: true }),
        async () => {
            await ok(empty());
            return core.run('line', { points: [ft(0, 0, 0), ft(1, 0, 0)], inside: group });
        },
    ]) {
        await ok(prepare());
        await ok(core.run('line', { points: [ft(60, 0, 0), ft(61, 0, 0)] }));
        await ok(core.undo());
        const before = everything(core),
            history = core.history();
        assert.equal(history.redo.length, 1);
        assert.deepEqual(await core.run('removeIfEmpty', { instance: group }), { ok: false, message: '' });
        assert.deepEqual([everything(core), core.history()], [before, history]);
    }
});

test('whether the group is empty is asked after the edits that still wait when it is left', async () => {
    const { core, group, other, empty } = await furnished();
    const [, left] = await Promise.all([empty(), core.run('removeIfEmpty', { instance: group })]);
    assert.deepEqual([left.ok, placed(core)], [true, [other]]);

    const again = await furnished();
    await ok(again.empty());
    const [, , asked] = await Promise.all([
        again.core.undo(),
        again.core.run('new'),
        again.core.run('removeIfEmpty', { instance: again.group }),
    ]);
    assert.deepEqual(asked, { ok: false, message: '' }, 'another model was opened');
    assert.deepEqual(again.core.history().undo.at(-1), 'New');
});

test('an emptied group that is being edited again, by way of a copy, stays', async () => {
    const { core, group, copy, empty } = await furnished();
    await ok(empty());
    assert.equal((await core.run('removeIfEmpty', { instance: group, inside: copy })).ok, false);
    assert.equal(placed(core).length, 3);
    assert.equal((await core.run('removeIfEmpty', { instance: copy })).ok, true);
    assert.equal(placed(core).length, 1);
});

test('a group that an undo emptied goes too, and a lost redo is told', async () => {
    const { core, group, other, empty } = await furnished();
    await ok(empty());
    await ok(core.run('rectangle', { corners: level(0, 0, 1, 1), inside: group }));
    await ok(core.undo());
    const left = await core.run('removeIfEmpty', { instance: group });
    assert.equal(left.message, `“Group” was empty, so its 2 copies were removed. ${REDO_LOST}`);
    assert.deepEqual([placed(core), core.history().redo], [[other], []]);

    await ok(core.undo());
    const again = await core.run('removeIfEmpty', { instance: group });
    assert.equal(again.message, '“Group” was empty, so its 2 copies were removed.', 'only the removal was undone');
    assert.deepEqual(placed(core), [other]);
});

test('a file with an empty group opens as it is', async () => {
    const { core, group, empty } = await furnished();
    await ok(empty());
    const saved = core.save(),
        before = model(core);
    const opened = await createCore();
    await ok(opened.open(saved));
    assert.deepEqual(model(opened), before);
    const left = await opened.run('removeIfEmpty', { instance: placed(opened)[0] });
    assert.equal(left.ok, true, 'until it is entered and left');
    assert.equal(placed(opened).includes(group), false);
});
