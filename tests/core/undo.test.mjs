// Undo and redo: each step goes back and forth exactly, up to the cap of 48 edits, or 144 steps of the kernel on one model.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, everything, faceToward, FT, ft, level, model, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const CAP = 48,
    KERNEL_CAP = 144;

/** Run the edits one by one and return the document as it was before the first and after each. */
/** @param {(core: any) => any} look */
async function record(core, edits, look = everything) {
    const states = [look(core)];
    for (const edit of edits) {
        await ok(edit());
        states.push(look(core));
    }
    return states;
}

/** Undo everything that can be undone, then redo it, and compare the document at every step. */
async function backAndForth(core, states, look = /** @type {(core: any) => any} */ (everything)) {
    const steps = core.history().undo.length,
        last = states.length - 1;
    const same = (at, how) => assert.deepEqual(look(core), states[at], `${how} to state ${at} of ${last}`);
    same(last, 'before the first undo,');
    for (let i = 1; i <= steps; i++) {
        await ok(core.undo());
        same(last - i, 'undo');
    }
    assert.deepEqual(await core.undo(), { ok: false, message: 'Nothing to undo.' });
    same(last - steps, 'one undo too many,');
    for (let i = 1; i <= steps; i++) {
        await ok(core.redo());
        same(last - steps + i, 'redo');
    }
    assert.deepEqual(await core.redo(), { ok: false, message: 'Nothing to redo.' });
    same(last, 'one redo too many,');
    return steps;
}

const pushes = (core, count, { definition, inside } = /** @type {{ definition?: string, inside?: string }} */ ({})) =>
    Array.from(
        { length: count },
        (_, i) => () =>
            core.run('push', {
                face: faceToward(core, UP, definition).id,
                distance: (i % 3 === 2 ? -0.05 : 0.1) * FT,
                inside,
            }),
    );

// Limitation: undo-reaches-48-steps
test('sixty pushes of a new model leave 48 steps, and each undoes and redoes exactly', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 4);
    assert.equal(await backAndForth(core, await record(core, pushes(core, 60))), CAP);
});

// The kernel keeps 50 steps of a copy and of an opened model, unless it is told to keep more (workaround 8).
const PLACES = {
    'a group made of faces': async (core) => {
        // a loose face and a loose edge, so that making the group takes two steps the undo list does not know
        await box(core, 0, 0, 4, 4, 4);
        const faces = core.faces().map((f) => f.id);
        await ok(core.run('rectangle', { corners: level(10, 0, 12, 2) }));
        await ok(core.run('line', { points: [ft(20, 0, 0), ft(22, 0, 0)] }));
        return (await ok(core.run('makeGroup', { faces }))).instance;
    },
    'a group made unique': async (core) => {
        const first = await boxGroup(core, 0, 0, 4, 4, 4);
        const made = await ok(core.run('transform', { instances: [first], matrix: moveBy(9, 0, 0), copy: true }));
        await ok(core.run('makeUnique', { instance: made.instances[0] }));
        return made.instances[0];
    },
    'what Follow Me made': async (core) => {
        const corners = [ft(0, 0, 0), ft(0, 1, 0), ft(0, 1, 1), ft(0, 0, 1)];
        const [profile] = (await ok(core.run('line', { points: corners, closed: true }))).faces;
        const path = (await ok(core.run('line', { points: [ft(0, 2, 0), ft(4, 2, 0)] }))).edges;
        await ok(core.run('followMe', { path, profile }));
    },
    'an opened model': async (core) => {
        const before = await createCore();
        await box(before, 0, 0, 4, 4, 4);
        await ok(core.open(before.save()));
    },
};
for (const [where, make] of Object.entries(PLACES)) {
    test(`sixty edits of two kernel steps in ${where} leave 48 steps too`, async () => {
        const core = await createCore(),
            inside = await make(core);
        const edits = Array.from(
            { length: 60 },
            (_, i) => () => core.run('lines', { lines: apart(2, 100 + 2 * i), inside }),
        );
        assert.equal(await backAndForth(core, await record(core, edits)), CAP);
    });
}

// Deleting or grouping a loose face with its lines takes two steps of the kernel, so these once counted as two edits.
for (const [what, edit] of Object.entries({
    Delete: (core, [face, ...lines]) => core.run('erase', { entities: [face, ...lines] }),
    'Make group': (core, [face]) => core.run('makeGroup', { faces: [face] }),
})) {
    test(`sixty times ${what} on a loose face leave 48 steps in an opened model`, async () => {
        const before = await createCore(),
            core = await createCore();
        for (let i = 0; i < 60; i++) await ok(before.run('rectangle', { corners: level(3 * i, 0, 3 * i + 2, 2) }));
        await ok(core.open(before.save()));
        const shapes = core.faces().map((f) => [f.id, ...f.edges]);
        const edits = shapes.map((shape) => () => edit(core, shape));
        assert.equal(await backAndForth(core, await record(core, edits, model), model), CAP);
    });
}

test('a group of the sample, whose geometry was drawn and not copied, keeps 48 steps', async () => {
    const core = await createCore();
    await ok(core.openSample());
    const { id: inside, definition } = core.read().instances.find((i) => i.name === 'Porch roof');
    assert.equal(await backAndForth(core, await record(core, pushes(core, 60, { definition, inside }))), CAP);
});

test('edits that never reach the kernel leave 48 steps wherever they are made', async () => {
    const core = await createCore();
    const instance = await boxGroup(core, 0, 0, 4, 4, 4);
    const edits = Array.from(
        { length: 60 },
        (_, i) => () =>
            i % 2
                ? core.run('paint', { instances: [instance], color: `#0000${String(i + 10)}` })
                : core.run('transform', { instances: [instance], matrix: moveBy(1, 0, 0) }),
    );
    assert.equal(await backAndForth(core, await record(core, edits)), CAP);
});

// The kernel keeps 400 steps of each model. The list stops at 144, so that the steps of a refused edit have room too.
for (const [where, setUp] of Object.entries({
    'a new model': [(core) => core.run('rectangle', { corners: level(0, 0, 100, 100) })],
    'a group': [
        (core) => core.run('rectangle', { corners: level(0, 0, 100, 100) }),
        (core) => core.run('makeGroup', { faces: core.faces().map((f) => f.id) }),
    ],
    'an opened model': [
        async (core) => {
            const other = await createCore();
            await ok(other.run('rectangle', { corners: level(0, 0, 100, 100) }));
            return core.open(other.save());
        },
    ],
})) {
    test(`edits of several kernel steps in ${where} are dropped before the kernel forgets them`, async () => {
        const core = await createCore();
        const fives = Array.from({ length: 40 }, (_, i) => apart(5, 100 + 5 * i));
        // recorded from the empty document on, so that an undo too many is compared too
        const steps = await backAndForth(
            core,
            await record(core, [
                ...setUp.map((edit) => () => edit(core)),
                ...fives.map((lines) => () => core.run('lines', { lines, inside: core.read().instances[0]?.id })),
            ]),
        );
        assert.equal(steps, Math.floor(KERNEL_CAP / 5));
    });
}

/** Lines a foot apart, beside everything else: the cheapest steps for the kernel. */
const apart = (count, from = 0) =>
    Array.from({ length: count }, (_, i) => [ft(60 + from + i, 0, 0), ft(60 + from + i, 1, 0)]);
const lineByLine = (core, lines) => lines.map((points) => () => core.run('line', { points }));

// Limitation: undo-reaches-48-steps
test('an edit of more steps than the kernel has room for makes the list shorter, and says so', async () => {
    const core = await createCore(),
        messages = [];
    const states = await record(
        core,
        [
            ...lineByLine(core, apart(48)),
            ...[2, 100].map((n) => () => core.run('lines', { lines: apart(n, 2 * n) })),
        ].map((edit) => async () => {
            const r = await edit();
            messages.push(r.message);
            return r;
        }),
    );
    // the edit of two steps takes the place of the oldest, as each edit does
    assert.deepEqual(messages.slice(-2), ['', 'The undo list was shortened: it goes back 44 steps now.']);
    assert.equal(await backAndForth(core, states), 44);
});

test('an edit that makes the list shorter says so after its own words', async () => {
    const core = await createCore();
    const { faces } = await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) })),
        { instance: inside } = await ok(core.run('makeGroup', { faces }));
    await ok(core.run('transform', { instances: [inside], matrix: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }));
    await ok(core.run('lines', { lines: apart(1), inside }));
    await ok(core.run('lines', { lines: apart(KERNEL_CAP - 1, 1), inside })); // all the steps that there is room for
    const [{ id: face }] = core.faces(core.read().instances[0].definition);
    const { message } = await core.run('inset', { face, distance: 0.5 * FT, inside });
    assert.equal(
        message,
        'This group is stretched, so the offset is not the same on every side. Measure it with Tape. The undo list was shortened: it goes back 2 steps now.',
    );
});

test('the newest step is kept, even when it alone is longer than the limit', async () => {
    const other = await createCore(),
        core = await createCore();
    await box(other, 0, 0, 4, 4, 4);
    await ok(core.open(other.save()));
    let message;
    const states = await record(core, [
        ...lineByLine(core, apart(3)),
        async () => {
            const r = await core.run('lines', { lines: apart(KERNEL_CAP + 1, 10) });
            message = r.message;
            return r;
        },
    ]);
    assert.deepEqual(core.history().undo, ['Lines']);
    assert.equal(message, 'The undo list was shortened: it goes back 1 step now.');
    assert.equal(await backAndForth(core, states), 1);
});

/** Edits that draw a 40' by 40' face around this many 2' by 2' faces, each of which fills a hole in it. */
const facade = (core, count) =>
    [
        ...Array.from({ length: count }, (_, i) => [1 + (i % 10) * 3.9, 1 + Math.floor(i / 10) * 3.9]).map(([x, y]) =>
            level(x, y, x + 2, y + 2),
        ),
        level(0, 0, 40, 40),
    ].map((corners) => () => core.run('rectangle', { corners }));
async function savedFacade(count) {
    const core = await createCore();
    for (const edit of facade(core, count)) await ok(edit());
    return core.save();
}
/** The face around the others. Its walls close only when the faces in its holes move out first (workaround 1). */
const around = (core) => core.faces().find((f) => f.holes.length).id;
const ZERO = 1e-6; // the kernel takes a push of a millionth of a meter for zero, and refuses it

// Each filled hole was once a step of its own, so that this push emptied the undo list (BUG-24).
for (const [where, left, setUp] of /** @type {[string, number, (core: any) => Promise<any[]>][]} */ ([
    // each of the 61 rectangles is a step, and the push costs two
    ['a new model', 48, async (core) => facade(core, 60)],
    // 47 steps on the model before it, then Open
    [
        'an opened model',
        48,
        async (core) => {
            const text = await savedFacade(60);
            return [...lineByLine(core, apart(47)), () => core.open(text)];
        },
    ],
])) {
    test(`a push with 60 filled holes in ${where} is one step on a full list, and refused corrections leave it so`, async () => {
        const core = await createCore();
        const states = await record(core, await setUp(core), model);
        assert.equal(core.history().undo.length, CAP);
        const face = around(core);
        await ok(core.run('push', { face, distance: 3 * FT }));
        states.push(model(core));
        assert.equal(core.history().undo.length, left);
        for (const distance of [ZERO, -ZERO]) {
            const refused = await core.run('push', { face, distance, correct: true });
            assert.deepEqual([refused.ok, refused.message], [false, 'Offset needs a distance other than zero.']);
            assert.equal(core.history().undo.length, left);
        }
        // the push ran again, so what it made has new ids
        assert.equal(await backAndForth(core, states, model), left);
    });
}

// A refused edit uses steps of the kernel before it is taken back, and once took them from the oldest edits (ARCH-23).
for (const [what, message, edit] of /** @type {[string, RegExp, (core: any) => any][]} */ ([
    [
        'a push of a face with eight filled holes',
        /a distance other than zero/,
        (core) => core.run('push', { face: around(core), distance: ZERO }),
    ],
    [
        'an edit refused after eight steps in the kernel',
        /has no length/,
        (core) => core.run('lines', { lines: [...apart(8, 100), [ft(0, 0, 0), ft(0, 0, 0)]] }),
    ],
])) {
    test(`${what} takes no earlier step out of a full list of an opened model`, async () => {
        const core = await createCore();
        await ok(core.open(await savedFacade(8)));
        const states = await record(core, lineByLine(core, apart(48)));
        const refused = await edit(core);
        assert.equal(refused.ok, false);
        assert.match(refused.message, message);
        assert.equal(await backAndForth(core, states), CAP);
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
    const root = () => core.faces(),
        placed = () => core.read().instances,
        last = () => placed().at(-1).id;
    const flat = [ft(50, 0, 0), ft(54, 0, 0), ft(54, 4, 0), ft(50, 4, 0)];
    let chain, a, b;
    const edits = {
        rectangle: () => core.run('rectangle', { corners: level(0, 0, 12, 8) }),
        inset: () => core.run('inset', { face: root()[0].id, distance: FT }),
        paint: () => core.run('paint', { faces: [root().find((f) => f.holes.length).id], color: '#336699' }),
        push: () => core.run('push', { face: root().find((f) => f.holes.length).id, distance: 3 * FT }),
        'line that splits a painted face': () => core.run('line', { points: [ft(6, 0, 3), ft(6, 1, 3)] }),
        circle: () =>
            core.run('circle', {
                center: ft(3, 0, 1.5),
                radius: 0.5 * FT,
                normal: [0, -1, 0],
                face: faceToward(core, [0, -1, 0]).id,
            }),
        arc: () => core.run('arc', { start: ft(30, 0, 0), end: ft(34, 0, 0), bulge: ft(32, 1, 0) }),
        'erase an arc': () =>
            core.run('erase', {
                entities: core
                    .edges()
                    .filter((e) => e.wire)
                    .map((e) => e.id),
            }),
        'open line': async () => {
            const r = await core.run('line', { points: flat });
            chain = r.value.edges;
            return r;
        },
        closeChain: () => core.run('closeChain', { points: flat, edges: chain }),
        'transform a face': () =>
            core.run('transform', { entities: [faceToward(core, [1, 0, 0]).id], matrix: moveBy(1, 0, 0) }),
        'copy a face': () =>
            core.run('transform', { entities: [faceToward(core, [1, 0, 0]).id], matrix: moveBy(3, 0, 0), copy: true }),
        makeGroup: async () => {
            const r = await core.run('makeGroup', { faces: root().map((f) => f.id) });
            a = r.value.instance;
            return r;
        },
        rename: () => core.run('rename', { instance: a, name: 'Walls' }),
        'copy a group': async () => {
            const r = await core.run('transform', { instances: [a], matrix: moveBy(0.5, 0.5, 1), copy: true });
            [b] = r.value.instances;
            return r;
        },
        // two steps on the same thing, which undo has to take back last first
        'paint both copies': () => core.run('paint', { instances: [a, b], color: '#339933' }),
        makeUnique: () => core.run('makeUnique', { instance: b }),
        'paint a group': () => core.run('paint', { instances: [b], color: '#993333' }),
        boolean: () => core.run('boolean', { kind: 'unite', instance: a, other: b }),
        explode: () => core.run('explode', { instance: a }),
        'a group to erase': () =>
            core.run('makeGroup', {
                faces: root()
                    .slice(0, 1)
                    .map((f) => f.id),
            }),
        'erase a group': () => core.run('erase', { instances: [last()] }),
        'path for Follow Me': () => core.run('line', { points: [ft(80, 0, 0), ft(90, 0, 0), ft(90, 10, 0)] }),
        'profile for Follow Me': () =>
            core.run('line', { points: [ft(80, 0, 0), ft(80, 1, 0), ft(80, 1, 1), ft(80, 0, 1)], closed: true }),
        followMe: () =>
            core.run('followMe', {
                path: core
                    .edges()
                    .filter((e) => e.wire)
                    .map((e) => e.id),
                profile: root().find((f) => f.outline.every((p) => Math.abs(p[0] - 80 * FT) < 1e-9)).id,
            }),
        openSample: () => core.openSample(),
        'after openSample': () => core.run('push', { face: faceToward(core, UP).id, distance: FT }),
        // the same: each step holds a place in the list that the other one moves
        'erase two groups': () =>
            core.run('erase', {
                instances: placed()
                    .slice(0, 2)
                    .map((i) => i.id),
            }),
    };
    const states = await record(core, Object.values(edits));
    states.forEach((s, i) => {
        if (i) assert.notDeepEqual(s, states[i - 1], `${Object.keys(edits)[i - 1]} changed nothing`);
    });
    assert.equal(await backAndForth(core, states), Object.keys(edits).length);
});

test('paint follows a face that is split, and undo and redo carry it along', async () => {
    const core = await createCore();
    await box(core, 0, 0, 6, 4, 3);
    const front = () =>
        core
            .faces()
            .filter((f) => f.normal[1] < -0.9)
            .map((f) => f.color);
    await ok(core.run('paint', { faces: [faceToward(core, [0, -1, 0]).id], color: '#336699' }));
    await ok(core.run('line', { points: [ft(3, 0, 0), ft(3, 0, 3)] }));
    assert.deepEqual(front(), ['#336699', '#336699']);
    await ok(core.undo());
    assert.deepEqual(front(), ['#336699']);
    await ok(core.redo());
    assert.deepEqual(front(), ['#336699', '#336699']);
});
