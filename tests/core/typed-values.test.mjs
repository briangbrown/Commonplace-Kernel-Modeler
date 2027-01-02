// A typed value changes only the edit it was typed for (D001-6). A tool gives its edit an `id`. A correction then
// `replaces` that edit, and a count such as 5x `follows` it. Whether the edit is still the newest step, in the same
// edit context, is found out when the typed value runs, not when it is typed.
// tests/scenarios/typed-values.spec.mjs does the same with the tools.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, faceToward, FT, ft3, level, model, moveBy, ok, UP, volumeOf } from './helpers.mjs';
import { createCore } from './seam.mjs';

const REFUSED = {
    ok: false,
    message: 'That value changed nothing: the edit it was for was refused, undone or followed by another.',
};
const volume = (core, definition = 'root') =>
    +ft3(core.read().definitions.find((d) => d.id === definition).volume).toFixed(6);
const top = (core, definition) => faceToward(core, UP, definition).id;
const push = (core, face, feet, names) => core.run('push', { face, distance: feet * FT, ...names });
const copyBy = (core, instance, feet, names) =>
    core.run('transform', { instances: [instance], matrix: moveBy(feet, 0, 0), copy: true, ...names });
/** What a count does: copies this many feet apart, in place of the ones that the edit it follows made. */
const count = (core, copies, feet, names) =>
    core.run('arrayCopies', {
        matrices: Array.from({ length: copies }, (_, i) => moveBy((i + 1) * feet, 0, 0)),
        ...names,
    });
const facesOf = (core) => core.faces().map((f) => f.id);
const places = (core) => core.read().instances.map((i) => +(i.matrix[12] / FT).toFixed(6));

/** Expect the values typed now to be refused, with the document and both step lists as they were. */
async function refused(core, ...values) {
    const before = everything(core),
        history = core.history();
    for (const value of values) assert.deepEqual(await value(), REFUSED);
    assert.deepEqual(everything(core), before);
    assert.deepEqual(core.history(), history);
}

test('each distance typed after a push corrects that push, and one undo takes all of it back', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const before = everything(core),
        face = top(core);
    await ok(push(core, face, 1, { id: 'push' }));
    for (const [feet, volumeThen] of [
        [2, 96],
        [-1, 48],
        [3, 112],
    ]) {
        await ok(push(core, face, feet, { replaces: 'push' }));
        assert.equal(volume(core), volumeThen);
        assert.deepEqual(core.history().undo, ['Rectangle', 'Push/Pull', 'Push/Pull']);
    }
    await ok(core.undo());
    assert.deepEqual(everything(core), before);
});

test('values typed faster than the edits run correct the same push, also after a refused one', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const face = top(core);
    const results = await Promise.all([
        push(core, face, 1, { id: 'push' }),
        push(core, face, 2, { replaces: 'push' }),
        push(core, face, 1e-6, { replaces: 'push' }),
        push(core, face, 3, { replaces: 'push' }),
    ]);
    assert.deepEqual(
        results.map((r) => r.ok),
        [true, true, false, true],
    );
    assert.equal(volume(core), 112);
    assert.equal(core.history().undo.length, 3);
});

test('after a refused correction that made the push run again, the next one still corrects it', async () => {
    const core = await createCore();
    const {
        faces: [floor],
    } = await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }));
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    const before = model(core),
        ring = core.faces().find((f) => f.holes.length).id;
    await ok(push(core, ring, 9, { id: 'walls' }));
    const ids = facesOf(core);
    // refused only once the kernel has pushed the ring, so the kernel cannot redo the push before
    assert.equal((await push(core, ring, 1e10, { replaces: 'walls' })).ok, false);
    assert.notDeepEqual(facesOf(core), ids, 'the push ran again');
    await ok(push(core, ring, 4, { replaces: 'walls' }));
    assert.equal(volume(core), 132);
    await ok(core.undo());
    assert.deepEqual(model(core), before);
});

// Each leaves another step than the copy as the newest one, or the copy itself after a redo.
for (const [what, follow] of Object.entries({
    'another edit': (core) => core.run('paint', { instances: [core.read().instances[0].id], color: '#336699' }),
    'another copy': (core) => copyBy(core, core.read().instances[0].id, 20, { id: 'other' }),
    'an undo': (core) => core.undo(),
    'an undo and a redo': (core) => {
        core.undo();
        return core.redo();
    },
    'Open, of the same model': (core) => core.open(core.save()),
})) {
    // Open reads the file before it asks for its step, so no value is typed while that step waits.
    for (const when of what.startsWith('Open') ? ['typed after it'] : ['typed after it', 'typed while it waits']) {
        test(`a copy followed by ${what} takes no distance and no count ${when}`, async () => {
            const core = await createCore();
            const original = await boxGroup(core, 0, 0, 4, 4, 4);
            await ok(copyBy(core, original, 5, { id: 'copy' }));
            const typed = [
                () => copyBy(core, original, 6, { replaces: 'copy' }),
                () => count(core, 3, 5, { follows: 'copy' }),
            ];
            if (when === 'typed after it') {
                await ok(follow(core));
                await refused(core, ...typed);
                return;
            }
            const other = follow(core),
                answers = typed.map((value) => value()); // all three are on the queue now
            await ok(other);
            const after = everything(core);
            assert.deepEqual(await Promise.all(answers), [REFUSED, REFUSED]);
            assert.deepEqual(everything(core), after);
        });
    }
}

test('a count finds the copies of the step before it, also when a count typed in between is refused', async () => {
    const core = await createCore();
    const original = await boxGroup(core, 0, 0, 4, 4, 4);
    const far = { matrices: [moveBy(1e30, 0, 0)], id: 'far', follows: 'copy' };
    const results = await Promise.all([
        copyBy(core, original, 5, { id: 'copy' }),
        core.run('arrayCopies', far),
        count(core, 3, 5, { follows: ['copy', 'far'] }),
    ]);
    assert.deepEqual(
        results.map((r) => r.ok),
        [true, false, true],
    );
    assert.equal(core.read().instances.length, 4);
    assert.deepEqual(core.history().undo.slice(-2), ['Transform', 'Array']);
});

test('a correction of a push that was refused changes nothing, whatever step is the newest', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    const before = everything(core),
        face = top(core);
    const [first, second] = await Promise.all([
        push(core, face, 1e-6, { id: 'push' }),
        push(core, face, 2, { replaces: 'push' }),
    ]);
    assert.equal(first.ok, false);
    assert.deepEqual(second, REFUSED);
    assert.deepEqual(everything(core), before);
});

/** A loose box, and a group of a box whose faces have the same ids: a file can hold both, as copies were groups once. */
async function twins() {
    const core = await createCore();
    await boxGroup(core, 0, 0, 4, 4, 4);
    const file = JSON.parse(core.save()),
        [{ mesh, colors }] = file.defs;
    await ok(core.open(JSON.stringify({ ...file, root: { mesh, colors } })));
    return core;
}

test('a distance for a push inside a copy never reaches the original, though their faces share ids', async () => {
    const core = await twins();
    const [{ id: inside, definition }] = core.read().instances,
        face = top(core, definition);
    assert.equal(face, top(core), 'the same id in the copy and in the original');
    const {
        instances: [twin],
    } = await ok(copyBy(core, inside, 10));
    await ok(push(core, face, 1, { id: 'push', inside }));
    // from outside the group, and from another copy of it
    await refused(
        core,
        () => push(core, face, 2, { replaces: 'push' }),
        () => push(core, face, 2, { replaces: 'push', inside: twin }),
    );
    assert.deepEqual([volume(core, definition), volume(core)], [80, 64]);
    await ok(push(core, face, 2, { replaces: 'push', inside }));
    assert.deepEqual([volume(core, definition), volume(core)], [96, 64]);
});

test('a correction typed before the group was left still corrects the push inside it', async () => {
    const core = await createCore();
    const inside = await boxGroup(core, 0, 0, 4, 4, 4),
        { definition } = core.read().instances[0],
        face = top(core, definition);
    // the last one is asked for outside the group, while the others still wait
    await Promise.all([
        push(core, face, 1, { id: 'push', inside }),
        push(core, face, 2, { replaces: 'push', inside }),
        core.run('rectangle', { corners: level(10, 0, 12, 2) }),
    ]);
    assert.equal(ft3(volumeOf(core, inside)).toFixed(2), '96.00');
});

test('a count follows a copy, its correction and another count, and each count is one step', async () => {
    const core = await createCore();
    const original = await boxGroup(core, 0, 0, 4, 4, 4),
        states = [];
    await ok(copyBy(core, original, 10, { id: 'copy' }));
    await ok(copyBy(core, original, 5, { replaces: 'copy' }));
    states.push(everything(core));
    await ok(count(core, 3, 5, { id: '3x', follows: 'copy' }));
    assert.deepEqual(places(core), [0, 5, 10, 15]);
    states.push(everything(core));
    await ok(count(core, 2, 5, { id: '2x', follows: '3x' }));
    assert.deepEqual(places(core), [0, 5, 10]);
    await refused(
        core,
        () => count(core, 4, 5, { follows: 'copy' }),
        () => copyBy(core, original, 6, { replaces: 'copy' }),
    );
    for (const state of states.reverse()) {
        await ok(core.undo());
        assert.deepEqual(everything(core), state);
    }
});

test('counts typed faster than the copy runs keep their order with an undo', async () => {
    const core = await createCore();
    const original = await boxGroup(core, 0, 0, 4, 4, 4);
    await Promise.all([
        copyBy(core, original, 5, { id: 'copy' }),
        count(core, 3, 5, { id: '3x', follows: 'copy' }),
        count(core, 2, 5, { id: '2x', follows: '3x' }),
        core.undo(),
    ]);
    assert.deepEqual(places(core), [0, 5, 10, 15], 'the undo took back the last count');
});

test('a count finds the copies that a refused correction made again', async () => {
    const core = await createCore();
    const {
        faces: [floor],
    } = await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }));
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    const {
        faces: [loose],
    } = await ok(core.run('rectangle', { corners: level(30, 0, 32, 2) }));
    await ok(core.run('transform', { entities: [loose], matrix: moveBy(5, 0, 0), copy: true, id: 'copy' }));
    const [first] = core.selected().faces;
    // no tool corrects a copy with a push: it is the edit that is refused after a kernel step
    assert.equal((await push(core, core.faces().find((f) => f.holes.length).id, 1e10, { replaces: 'copy' })).ok, false);
    assert.ok(!facesOf(core).includes(first), 'the copy ran again');
    await ok(count(core, 3, 5, { follows: 'copy' }));
    const left = core.faces().map((f) => Math.round(Math.min(...f.outline.map((p) => p[0])) / FT));
    assert.deepEqual(
        left.sort((a, b) => a - b),
        [0, 1, 30, 35, 40, 45],
    );
    assert.deepEqual(places(core), []);
});
