// An operation is for what was there when it was asked for, and it waits on the queue until it runs (D001-7).
// Then it finds its model, its group, its faces and its instances again, or it is refused and leaves everything as it was.
// The first tests ask it of every operation of the application.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, faceToward, FT, ft, ft3, level, moveBy, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

const GONE = {
    model: 'Another model was opened meanwhile, so that changed nothing.',
    group: 'That group no longer exists.',
    face: 'That face is no longer there.',
    chosen: 'What you chose is no longer there.',
    edit: 'That value changed nothing: the edit it was for was refused, undone or followed by another.',
};
const OPEN = [ft(0, 20, 0), ft(4, 20, 0), ft(4, 24, 0)];

/** A model with a loose solid, a loose face, a loose line, and two groups, of which the first was just copied. */
async function furnished() {
    const core = await createCore();
    const a = await boxGroup(core, 0, 0, 4, 4, 4),
        b = await boxGroup(core, 2, 2, 6, 6, 6);
    await box(core, 20, 0, 24, 4, 4);
    const top = faceToward(core, UP).id;
    const {
        faces: [loose],
    } = await ok(core.run('rectangle', { corners: level(30, 0, 32, 2) }));
    const { edges } = await ok(core.run('line', { points: OPEN }));
    const {
        instances: [copy],
    } = await ok(core.run('transform', { instances: [a], matrix: moveBy(0, 40, 0), copy: true, id: 'copy' }));
    return { core, a, b, copy, top, loose, edges };
}

/**
 * Calls of every operation: its arguments, and the target that a test erases before it, with the refusal that follows.
 * Nobody asked for one that is `silent`, so it says nothing either.
 * @type {{ op: string, on?: string, call: (all: any) => object, gone?: string, silent?: boolean }[]}
 */
const CALLS = [
    { op: 'line', call: () => ({ points: OPEN.map(([x, y]) => [x, y, 1]) }) },
    { op: 'rectangle', call: () => ({ corners: level(40, 0, 44, 4) }) },
    { op: 'circle', call: () => ({ center: ft(50, 0, 0), radius: 1, normal: UP }) },
    { op: 'arc', call: () => ({ start: ft(50, 0, 0), end: ft(54, 0, 0), bulge: ft(52, 1, 0) }) },
    // typed-values.test.mjs has its other targets
    { op: 'arrayCopies', call: () => ({ matrices: [moveBy(0, 50, 0)], follows: 'copy' }), gone: GONE.edit },
    { op: 'closeChainAsGroup', on: 'edges', call: ({ edges }) => ({ points: OPEN, edges }), gone: GONE.chosen },
    { op: 'push', on: 'top', call: ({ top }) => ({ face: top, distance: FT }), gone: GONE.face },
    { op: 'inset', on: 'top', call: ({ top }) => ({ face: top, distance: FT }), gone: GONE.face },
    { op: 'transform', on: 'a', call: ({ a }) => ({ instances: [a], matrix: moveBy(1, 0, 0) }), gone: GONE.group },
    {
        op: 'transform',
        on: 'a',
        call: ({ a }) => ({ instances: [a], matrix: moveBy(1, 0, 0), copy: true }),
        gone: GONE.group,
    },
    {
        op: 'transform',
        on: 'top',
        call: ({ top }) => ({ entities: [top], matrix: moveBy(0, 0, 1) }),
        gone: GONE.chosen,
    },
    { op: 'erase', on: 'a', call: ({ a, b }) => ({ instances: [b, a] }), gone: GONE.group },
    { op: 'erase', on: 'top', call: ({ top, loose }) => ({ entities: [loose, top] }), gone: GONE.chosen },
    { op: 'paint', on: 'top', call: ({ top }) => ({ faces: [top], color: '#336699' }), gone: GONE.face },
    { op: 'paint', on: 'a', call: ({ a }) => ({ instances: [a], color: '#336699' }), gone: GONE.group },
    { op: 'makeGroup', on: 'loose', call: ({ loose }) => ({ faces: [loose] }), gone: GONE.face },
    { op: 'makeGroup', on: 'edges', call: ({ loose, edges }) => ({ faces: [loose], edges }), gone: GONE.chosen },
    { op: 'makeUnique', on: 'a', call: ({ a }) => ({ instance: a }), gone: GONE.group },
    { op: 'rename', on: 'a', call: ({ a }) => ({ instance: a, name: 'Walls' }), gone: GONE.group },
    // empty-group.test.mjs has its other cases
    { op: 'removeIfEmpty', call: ({ a }) => ({ instance: a }), silent: true },
    { op: 'explode', on: 'a', call: ({ a }) => ({ instance: a }), gone: GONE.group },
    { op: 'boolean', on: 'a', call: ({ a, b }) => ({ kind: 'unite', instance: a, other: b }), gone: GONE.group },
    { op: 'boolean', on: 'b', call: ({ a, b }) => ({ kind: 'subtract', instance: a, other: b }), gone: GONE.group },
    { op: 'followMe', on: 'edges', call: ({ edges, loose }) => ({ path: edges, profile: loose }), gone: GONE.chosen },
    { op: 'followMe', on: 'loose', call: ({ edges, loose }) => ({ path: edges, profile: loose }), gone: GONE.face },
];
const TARGETS = { a: 'group', b: 'second group', top: 'face of a solid', loose: 'loose face', edges: 'lines' };

test('every operation of the application is in the tests below', async () => {
    const core = await createCore();
    assert.deepEqual(
        [...new Set(CALLS.map(({ op }) => op))].sort(),
        core
            .operations()
            .filter((op) => op !== 'replaceDocument')
            .sort(),
        'a new operation names its targets to `transact`, and gets a line in CALLS',
    );
});

for (const [n, { op, call, gone, silent }] of CALLS.entries()) {
    if (CALLS.findIndex((c) => c.op === op) < n) continue;
    test(`${op}, asked for just after New, does nothing to the new model and nothing to the last one`, async () => {
        const all = await furnished(),
            { core } = all,
            before = everything(core),
            { undo } = core.history();
        const [made, answer] = await Promise.all([core.run('new'), core.run(op, call(all))]);
        assert.equal(made.ok, true);
        const message = gone === GONE.edit ? GONE.edit : GONE.model;
        assert.deepEqual(answer, { ok: false, message: silent ? '' : message });
        assert.deepEqual(core.history(), { undo: [...undo, 'New'], redo: [] });
        const { definitions, instances } = core.read();
        assert.deepEqual([definitions.length, definitions[0].counts.vertexCount, instances.length], [1, 0, 0]);
        await ok(core.undo());
        assert.deepEqual(everything(core), before);
    });
}

for (const { op, on, call, gone } of CALLS.filter((c) => c.on)) {
    test(`${op} is refused without its ${TARGETS[on]}, and changes nothing: ${Object.keys(call({}))}`, async () => {
        const all = await furnished(),
            { core } = all,
            target = [all[on]].flat();
        await ok(core.run('erase', ['a', 'b'].includes(on) ? { instances: target } : { entities: target }));
        // something to redo, which a refusal must leave too
        await ok(core.run('line', { points: [ft(60, 0, 0), ft(61, 0, 0)] }));
        await ok(core.undo());
        const before = everything(core),
            history = core.history();
        assert.deepEqual(await core.run(op, call(all)), { ok: false, message: gone });
        assert.deepEqual(everything(core), before);
        assert.deepEqual(core.history(), history);
    });
}

test('an edit inside a group that waits behind the erasure of that group is refused, and the group stays gone', async () => {
    const { core, b, top } = await furnished();
    const { definition } = core.read().instances.find((i) => i.id === b),
        face = faceToward(core, UP, definition).id,
        { undo } = core.history();
    const answers = await Promise.all([
        core.run('erase', { instances: [b] }),
        core.run('push', { face, distance: FT, inside: b }),
        core.run('rectangle', { corners: level(0, 0, 1, 1), inside: b }),
        core.run('push', { face: top, distance: FT }), // in the model itself
    ]);
    const refused = { ok: false, message: GONE.group };
    assert.deepEqual([answers[1], answers[2]], [refused, refused]);
    assert.equal(answers[3].ok, true);
    assert.deepEqual(core.history().undo, [...undo, 'Erase', 'Push/Pull']);
});

test('an edit inside a copy that waits behind Make unique changes that copy alone, and so does its correction', async () => {
    const { core, a, copy } = await furnished();
    const face = faceToward(core, UP, core.read().instances.find((i) => i.id === copy).definition).id;
    const answers = await Promise.all([
        core.run('makeUnique', { instance: copy }),
        core.run('push', { face, distance: 3 * FT, inside: copy, id: 'push' }),
        core.run('push', { face, distance: FT, inside: copy, replaces: 'push' }),
    ]);
    assert.deepEqual(
        answers.map((r) => r.ok),
        [true, true, true],
    );
    assert.deepEqual(
        [a, copy].map((id) => ft3(volumeOf(core, id)).toFixed(2)),
        ['64.00', '80.00'],
    );
});

test('a new name that waits behind Make unique is for that copy alone', async () => {
    const { core, a, copy } = await furnished();
    await Promise.all([
        core.run('makeUnique', { instance: copy }),
        core.run('rename', { instance: copy, name: 'Annex' }),
    ]);
    const name = (id) => core.read().instances.find((i) => i.id === id).name;
    assert.deepEqual([name(a), name(copy)], ['Group', 'Annex']);
});

const SCALE_Z = (f) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, f, 0, 0, 0, 0, 1];
for (const [what, matrix] of Object.entries({
    'flattens it': SCALE_Z(0),
    'has no numbers in it': moveBy(NaN, 0, 0),
    'moves it to infinity': moveBy(Infinity, 0, 0),
    'moves it too far to be opened again': moveBy(1e10, 0, 0),
})) {
    for (const copy of [false, true]) {
        test(`a matrix that ${what} places no ${copy ? 'copy of a ' : ''}group`, async () => {
            const { core, a } = await furnished();
            const before = everything(core),
                history = core.history();
            const refused = await core.run('transform', { instances: [a], matrix, copy });
            assert.equal(refused.ok, false);
            assert.match(refused.message, /could not be opened again\.$/);
            assert.deepEqual(everything(core), before);
            assert.deepEqual(core.history(), history);
            await ok(core.run('transform', { instances: [a], matrix: SCALE_Z(0.01), copy }));
            await ok(core.open(core.save()));
        });
    }
}

test('an error of the display fails no edit, undo or redo, and is told and reported', async () => {
    const { core, top, a } = await furnished();
    const before = everything(core),
        { undo } = core.history();
    core.breakDisplay('the display is broken');
    const pushed = await core.run('push', { face: top, distance: FT });
    assert.deepEqual([pushed.ok, pushed.message, core.shownWhole()], [true, '', false]);
    assert.deepEqual(core.history().undo, [...undo, 'Push/Pull']);
    const after = everything(core);
    assert.notDeepEqual(after, before);

    const undone = await core.undo();
    assert.deepEqual([undone.ok, undone.message, core.shownWhole()], [true, 'Undo: Push/Pull', false]);
    assert.deepEqual(everything(core), before);
    const redone = await core.redo();
    assert.deepEqual([redone.ok, redone.message, core.shownWhole()], [true, 'Redo: Push/Pull', false]);
    assert.deepEqual(everything(core), after);

    const refused = await core.run('transform', { instances: [a], matrix: SCALE_Z(0) });
    assert.equal(refused.ok, false);
    assert.match(refused.message, /^That would leave a group .* again\.$/);
    assert.deepEqual(core.reported(), Array(4).fill('the display is broken'));

    core.breakDisplay();
    await ok(core.run('push', { face: top, distance: FT }));
    assert.equal(core.shownWhole(), true, 'the next drawing takes the notice away');
});

test('only finished edits are saved: in the middle of one there is no text, and then there is the new one', async () => {
    const { core } = await furnished();
    const before = core.save(),
        seen = [];
    const points = (x) => [ft(x, 60, 0), ft(x, 61, 0)];
    const slow = (lines) =>
        core.run('lines', {
            lines,
            between: () => new Promise(setImmediate).then(() => seen.push(core.save())),
        });
    await ok(slow([points(0), points(1)]));
    const after = core.save();
    assert.notEqual(after, before);
    assert.equal((await slow([points(2), [ft(0, 0, 0), ft(0, 0, 0)]])).ok, false, 'refused at its second line');
    assert.equal(core.save(), after);
    assert.deepEqual(seen, [null, null, null]);
});

test('a name is no longer than one that opens again, also when a number is added to it', async () => {
    const { core, a, copy } = await furnished();
    const named = await core.run('rename', { instance: a, name: `${'W'.repeat(256)}alls` });
    assert.deepEqual([named.ok, named.message], [true, 'A name longer than 256 characters was cut.']);
    await ok(core.run('makeUnique', { instance: copy }));
    const names = () => core.read().instances.map((i) => i.name);
    const made = names();
    assert.deepEqual([made[0], made[2]], ['W'.repeat(256), `${'W'.repeat(254)} 2`]);
    await ok(core.open(core.save()));
    assert.deepEqual(names(), made);
});

test('a refusal leaves the selection, also when it comes after the operation said what to select', async () => {
    const core = await createCore(),
        far = 3.27e9;
    const group = await boxGroup(core, far, 0, far + 4, 4, 4); // still near enough to be opened again
    await ok(core.run('transform', { instances: [group], matrix: moveBy(3e7, 0, 0) }));
    const selected = core.selected();
    assert.deepEqual(selected.instances, [group]);
    const refused = await core.run('explode', { instance: group });
    assert.equal(refused.ok, false);
    assert.match(refused.message, /^That reaches more than .* could not be opened again\.$/);
    assert.deepEqual(core.selected(), selected);
});

test('an operation that ends after another group was entered leaves the selection there alone', async () => {
    const { core, b, loose } = await furnished();
    const [grouped] = await Promise.all([
        core.run('makeGroup', { faces: [loose] }),
        core.run('rectangle', { corners: level(0, 0, 1, 1), inside: b }),
    ]);
    assert.equal(grouped.ok, true);
    assert.deepEqual(core.selected().instances, []);
    const { faces } = await ok(core.run('rectangle', { corners: level(60, 0, 64, 4) }));
    await ok(core.run('makeGroup', { faces }));
    const made = core.read().instances.at(-1).id;
    assert.deepEqual(core.selected().instances, [made], 'in the model, where it is made, a new group is selected');
});

test('Offset leaves selected what it does not replace', async () => {
    const { core, loose, top } = await furnished();
    await ok(core.run('makeGroup', { faces: [loose] }));
    const selected = core.selected();
    assert.equal(selected.instances.length, 1);
    await ok(core.run('inset', { face: top, distance: FT / 2 }));
    assert.deepEqual(core.selected(), selected);
});
