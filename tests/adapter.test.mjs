// The kernel adapter by itself (D003): what its geometry answers, in plain data. What the operations make of it is
// tested in tests/core/, and the code table in tests/contract.test.mjs.
import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { createKernel } from '../src/core/kernel/index.ts';
import { K } from '../src/packages.ts';

/** @type {[number, number, number][]} */
const SQUARE = [
    [0, 0, 0],
    [2, 0, 0],
    [2, 2, 0],
    [0, 2, 0],
];
before(() => K.loadKernel());

const draw = (geometry, points) => geometry.one('root', 'drawLine', (m) => K.draw.line(m, { points, closed: true }));
/** What an edit answers when it is made. */
function made(result) {
    if (result.ok) return result.value;
    throw new Error(`Refused: ${result.error.code}`);
}
/** What it answers when it is refused. */
function refusal(result) {
    if (result.ok === false) return result.error;
    throw new Error('It was not refused');
}
/** A geometry with a square in its root, and the id of its face. */
async function square(kernel = createKernel({ kernel: K, release: 'any' })) {
    const geometry = kernel.geometry();
    geometry.create('root');
    const { answer } = made(await draw(geometry, SQUARE));
    return { geometry, face: answer.created.faces[0] };
}
const push = (geometry, face, distance) =>
    geometry.one('root', 'pushFace', (m) => K.offset(m, { mode: 'push', faceIds: [face], distance }));

test('an edit answers with the faces that it made and where they come from', async () => {
    const { geometry, face } = await square(),
        across = /** @type {[number, number, number][]} */ ([
            [1, 0, 0],
            [1, 2, 0],
        ]),
        line = await geometry.one('root', 'drawLine', (m) => K.draw.line(m, { points: across })),
        [{ definition, became }] = made(line).lineage;
    assert.deepEqual(line.notices, []);
    assert.equal(definition, 'root');
    assert.deepEqual(
        became.faces.flatMap((f) => f.from),
        became.faces.map(() => face),
    );
    assert.deepEqual(became.faces.map((f) => f.id).sort(), geometry.query('root').faceIds().sort());
});

test('a refused edit answers with a code, its kind and the words of the kernel, and changes nothing', async () => {
    const { geometry, face } = await square(),
        saved = () => JSON.stringify(geometry.save('root').mesh),
        was = saved(),
        error = refusal(await push(geometry, face, 0));
    const { message, ...kernel } = error.kernel;
    assert.deepEqual(
        [error.code, error.kind, kernel],
        ['geometry.distance-too-small', 'geometry', { verb: 'offset', code: 'zero-distance', cause: '(distance 0)' }],
    );
    assert.ok(message.length > 10, message);
    assert.equal(saved(), was);
    const gone = refusal(await push(geometry, 'no such face', 1));
    assert.deepEqual([gone.code, gone.kind], ['geometry.entity-gone', 'stale']);
});

test('what the kernel has to say about an edit that it made comes along as a notice', async () => {
    const { geometry, face } = await square();
    made(await push(geometry, face, 1));
    const corner = [
        [2, 2, 1],
        [3, 2, 1],
        [3, 3, 1],
        [2, 3, 1],
    ];
    const { notices } = await draw(geometry, corner);
    assert.deepEqual(
        notices.map(({ code, kernel }) => [code, kernel.verb, kernel.code]),
        [['geometry.outline-touches-corner', 'draw.line', 'point-touch']],
    );
});

test('an edit with several verbs has to say which one it runs', async () => {
    const { geometry } = await square(),
        other = geometry.newModel();
    const unite = (named) => geometry.one('root', 'combine', (m) => K.unite(m, { other }), named);
    await assert.rejects(unite(undefined), /combine has to say which of its verbs it runs/);
    await assert.rejects(unite('offset'), /combine has to say/);
    assert.equal(refusal(await unite('unite')).kernel.verb, 'unite');
});

test('undo and redo take one step, and say when there is none', async () => {
    const { geometry } = await square(),
        faces = () => geometry.query('root').faceIds().length,
        none = { ok: false, error: { code: 'history.unreachable', kind: 'unavailable', data: {} }, notices: [] };
    assert.deepEqual(geometry.redo('root'), none);
    assert.deepEqual([geometry.undo('root').ok, faces()], [true, 0]);
    assert.deepEqual(geometry.undo('root'), none);
    assert.deepEqual([geometry.redo('root').ok, faces()], [true, 1]);
});

test('a definition is found by its id until it is released, and takes no second model', async () => {
    const { geometry } = await square();
    geometry.adopt('copy', geometry.copyOf(geometry.modelOf('root')));
    assert.throws(() => geometry.create('copy'), /is there already/);
    geometry.release('copy');
    assert.deepEqual(geometry.definitions(), ['root']);
    assert.throws(() => geometry.save('copy'), /There is no definition copy/);
});

// The kernel keeps 50 steps of a clone and of a loaded model, unless it is told to keep more (workaround 8).
test('a model becomes a definition only if the kernel keeps the steps that undo needs', async () => {
    const kernel = createKernel({ kernel: K, release: 'any' }),
        { geometry } = await square(kernel),
        opened = (read) => {
            const r = read(geometry.save('root'));
            if (r.ok === false) throw new Error(r.error.message);
            return r.model;
        };
    geometry.adopt('copy', geometry.copyOf(geometry.modelOf('root')));
    geometry.adopt('opened', opened(kernel.loadModel));
    for (const def of geometry.definitions()) {
        const steps = geometry.undoable(def),
            line = (x) =>
                /** @type {[number, number, number][]} */ ([
                    [x, -2, 0],
                    [x, -1, 0],
                ]);
        for (let i = 0; i < steps + 10; i++)
            made(await geometry.one(def, 'drawLine', (m) => K.draw.line(m, { points: line(i) })));
        for (let i = 0; i < steps; i++) assert.equal(geometry.undo(def).ok, true, `${def}, step ${i}`);
    }
    for (const model of [new K.Model(), geometry.modelOf('root').clone(), opened(K.loadModel)])
        assert.throws(() => geometry.adopt('short', model), /would forget steps that undo needs/);
});

test('a start names the writer of every new id, and refuses one that was used before', async () => {
    const kernel = createKernel({ kernel: K, release: '1.2.3' }),
        stamps = { kernel: '1.2.3', meshFormat: K.MESH_FORMAT_VERSION };
    assert.deepEqual(kernel.stamps(), { ...stamps, writer: null });
    const geometry = kernel.geometry(),
        drawn = async (z) => {
            const points = SQUARE.map(([x, y]) => /** @type {[number, number, number]} */ ([x, y, z]));
            return made(await draw(geometry, points)).answer.created.faces[0];
        };
    geometry.create('root'); // as the empty document of the page, which is there before the kernel starts
    await kernel.start('firstwriter1');
    assert.deepEqual(kernel.stamps(), { ...stamps, writer: 'firstwriter1' });
    assert.match(await drawn(0), /^firstwriter1_/);
    await kernel.start('secondwriter');
    assert.match(await drawn(1), /^secondwriter_/);
    await assert.rejects(kernel.start('firstwriter1'), /^RangeError: This writer was used before/);
    for (const bad of ['zoe', 'Ana', '1a', '', 'a_b', 'a'.repeat(25)])
        await assert.rejects(kernel.start(bad), /^RangeError: The kernel takes no writer of this form/, bad);
    assert.equal(kernel.stamps().writer, 'secondwriter');
    assert.match(await drawn(2), /^secondwriter_/, 'a refused start changes nothing');
    assert.equal(geometry.query('root').faceIds().length, 3);
});
