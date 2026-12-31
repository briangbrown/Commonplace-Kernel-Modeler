// Undo and redo: each step goes back and forth exactly, up to the cap of 48.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, faceToward, FT, ft, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const CAP = 48;

/** Run the edits one by one and return the document as it was before the first and after each. */
async function record(core, edits) {
    const states = [everything(core)];
    for (const edit of edits) { await ok(edit()); states.push(everything(core)); }
    return states;
}

/** Undo everything that can be undone, then redo it, and compare the document at every step. */
async function backAndForth(core, states) {
    const steps = core.history().undo.length, last = states.length - 1;
    const same = (at, how) => assert.deepEqual(everything(core), states[at], `${how} to state ${at} of ${last}`);
    same(last, 'before the first undo,');
    for (let i = 1; i <= steps; i++) { await ok(core.undo()); same(last - i, 'undo'); }
    assert.deepEqual(await core.undo(), { ok: false, message: 'Nothing to undo.' });
    same(last - steps, 'one undo too many,');
    for (let i = 1; i <= steps; i++) { await ok(core.redo()); same(last - steps + i, 'redo'); }
    assert.deepEqual(await core.redo(), { ok: false, message: 'Nothing to redo.' });
    same(last, 'one redo too many,');
    return steps;
}

const pushes = (core, count, { definition, inside } = {}) => Array.from({ length: count }, (_, i) =>
    () => core.run('push', { face: faceToward(core, UP, definition).id, distance: (i % 3 === 2 ? -0.05 : 0.1) * FT, inside }));

test('sixty pushes of a new model leave 48 steps, and each undoes and redoes exactly', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    assert.equal(await backAndForth(core, await record(core, pushes(core, 60))), CAP);
});

test('the same holds inside a group, which has a shorter history in the kernel', async () => {
    const core = await createCore();
    // a loose face and a loose edge, so that making the group takes two steps the undo list does not know
    await box(core, 0, 0, 4, 4, 4);
    const solid = core.faces().map((f) => f.id);
    await ok(core.run('rectangle', { corners: level(10, 0, 12, 2) }));
    await ok(core.run('line', { points: [ft(20, 0, 0), ft(22, 0, 0)] }));
    const inside = (await ok(core.run('makeGroup', { faces: solid }))).instance;
    const { definition } = core.read().instances[0];
    assert.equal(await backAndForth(core, await record(core, pushes(core, 60, { definition, inside }))), CAP);
});

test('the same holds for a model that was opened', async () => {
    const before = await createCore(), core = await createCore();
    await box(before, 0, 0, 4, 4, 4);
    await ok(core.open(before.save()));
    assert.equal(await backAndForth(core, await record(core, pushes(core, 60))), CAP);
});

test('the same holds for edits that never reach the kernel', async () => {
    const core = await createCore();
    const instance = await boxGroup(core, 0, 0, 4, 4, 4);
    const edits = Array.from({ length: 60 }, (_, i) => () => (i % 2
        ? core.run('paint', { instances: [instance], color: `#0000${String(i + 10)}` })
        : core.run('transform', { instances: [instance], matrix: moveBy(1, 0, 0) })));
    assert.equal(await backAndForth(core, await record(core, edits)), CAP);
});

// The kernel keeps 400 steps of a new model, but 50 of a group's or an opened one (workaround 8).
for (const [where, setUp] of Object.entries({
    'a new model': [(core) => core.run('rectangle', { corners: level(0, 0, 100, 100) })],
    'a group': [
        (core) => core.run('rectangle', { corners: level(0, 0, 100, 100) }),
        (core) => core.run('makeGroup', { faces: core.faces().map((f) => f.id) }),
    ],
    'an opened model': [async (core) => {
        const other = await createCore();
        await ok(other.run('rectangle', { corners: level(0, 0, 100, 100) }));
        return core.open(other.save());
    }],
})) {
    test(`edits of several kernel steps in ${where} are dropped before the kernel forgets them`, async () => {
        const core = await createCore();
        let face;
        const inset = async () => {
            const [group] = core.read().instances;
            face ??= core.faces(group?.definition)[0].id;
            const r = await core.run('inset', { face, distance: 0.5 * FT, inside: group?.id });
            [face] = r.value.faces;
            return r;
        };
        // recorded from the empty document on, so that an undo too many is compared too
        const steps = await backAndForth(core, await record(core, [...setUp.map((edit) => () => edit(core)), ...Array(40).fill(inset)]));
        assert.ok(steps > 0 && steps < CAP, `${steps} steps`);
    });
}

test('a new edit after an undo empties the redo list', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    await ok(core.undo());
    assert.equal(core.history().redo.length, 1);
    await ok(core.run('rectangle', { corners: level(10, 0, 12, 2) }));
    const after = everything(core);
    assert.deepEqual(core.history().redo, []);
    assert.deepEqual(await core.redo(), { ok: false, message: 'Nothing to redo.' });
    assert.deepEqual(everything(core), after);
});

test('one of each operation undoes and redoes exactly', async () => {
    const core = await createCore();
    const root = () => core.faces(), placed = () => core.read().instances, last = () => placed().at(-1).id;
    const flat = [ft(50, 0, 0), ft(54, 0, 0), ft(54, 4, 0), ft(50, 4, 0)];
    let chain, a, b;
    const edits = {
        rectangle: () => core.run('rectangle', { corners: level(0, 0, 12, 8) }),
        inset: () => core.run('inset', { face: root()[0].id, distance: FT }),
        paint: () => core.run('paint', { faces: [root().find((f) => f.holes.length).id], color: '#336699' }),
        push: () => core.run('push', { face: root().find((f) => f.holes.length).id, distance: 3 * FT }),
        'line that splits a painted face': () => core.run('line', { points: [ft(6, 0, 3), ft(6, 1, 3)] }),
        circle: () => core.run('circle', { center: ft(3, 0, 1.5), radius: 0.5 * FT, normal: [0, -1, 0], face: faceToward(core, [0, -1, 0]).id }),
        arc: () => core.run('arc', { start: ft(30, 0, 0), end: ft(34, 0, 0), bulge: ft(32, 1, 0) }),
        'erase an arc': () => core.run('erase', { entities: core.edges().filter((e) => e.wire).map((e) => e.id) }),
        'open line': async () => { const r = await core.run('line', { points: flat }); chain = r.value.edges; return r; },
        closeChainAsGroup: () => core.run('closeChainAsGroup', { points: flat, edges: chain }),
        'transform a face': () => core.run('transform', { entities: [faceToward(core, [1, 0, 0]).id], matrix: moveBy(1, 0, 0) }),
        'copy a face': () => core.run('transform', { entities: [faceToward(core, [1, 0, 0]).id], matrix: moveBy(3, 0, 0), copy: true }),
        makeGroup: async () => { const r = await core.run('makeGroup', { faces: root().map((f) => f.id) }); a = r.value.instance; return r; },
        rename: () => core.run('rename', { instance: a, name: 'Walls' }),
        'copy a group': async () => { const r = await core.run('transform', { instances: [a], matrix: moveBy(0.5, 0.5, 1), copy: true }); [b] = r.value.instances; return r; },
        // two steps on the same thing, which undo has to take back last first
        'paint both copies': () => core.run('paint', { instances: [a, b], color: '#339933' }),
        makeUnique: () => core.run('makeUnique', { instance: b }),
        'paint a group': () => core.run('paint', { instances: [b], color: '#993333' }),
        boolean: () => core.run('boolean', { kind: 'unite', instance: a, other: b }),
        explode: () => core.run('explode', { instance: a }),
        'erase a group': () => core.run('erase', { instances: [last()] }),
        'path for Follow Me': () => core.run('line', { points: [ft(80, 0, 0), ft(90, 0, 0), ft(90, 10, 0)] }),
        'profile for Follow Me': () => core.run('line', { points: [ft(80, 0, 0), ft(80, 1, 0), ft(80, 1, 1), ft(80, 0, 1)], closed: true }),
        followMe: () => core.run('followMe', { path: core.edges().filter((e) => e.wire).map((e) => e.id), profile: root().find((f) => f.outline.every((p) => Math.abs(p[0] - 80 * FT) < 1e-9)).id }),
        openSample: () => core.openSample(),
        'after openSample': () => core.run('push', { face: faceToward(core, UP).id, distance: FT }),
        // the same: each step holds a place in the list that the other one moves
        'erase two groups': () => core.run('erase', { instances: placed().slice(0, 2).map((i) => i.id) }),
    };
    const states = await record(core, Object.values(edits));
    states.forEach((s, i) => { if (i) assert.notDeepEqual(s, states[i - 1], `${Object.keys(edits)[i - 1]} changed nothing`); });
    assert.equal(await backAndForth(core, states), Object.keys(edits).length);
});

test('paint follows a face that is split, and undo and redo carry it along', async () => {
    const core = await createCore();
    await box(core, 0, 0, 6, 4, 3);
    const front = () => core.faces().filter((f) => f.normal[1] < -0.9).map((f) => f.color);
    await ok(core.run('paint', { faces: [faceToward(core, [0, -1, 0]).id], color: '#336699' }));
    await ok(core.run('line', { points: [ft(3, 0, 0), ft(3, 0, 3)] }));
    assert.deepEqual(front(), ['#336699', '#336699']);
    await ok(core.undo());
    assert.deepEqual(front(), ['#336699']);
    await ok(core.redo());
    assert.deepEqual(front(), ['#336699', '#336699']);
});
