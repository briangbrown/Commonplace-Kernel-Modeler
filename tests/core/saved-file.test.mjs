// What a saved file holds (D011): the model and no list of the steps that led to it, so an unchanged model gives the same text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { before } from 'node:test';
import { K, KERNEL_FLOOR, KERNEL_RELEASE } from '../../src/packages.ts';
import { deserializeDoc } from '../fixtures/first-release.mjs';
import { frozen } from '../fixtures/index.mjs';
import { box, boxGroup, faceToward, FT, ft, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** The document of a text in a new session, as after a reload. */
async function reopened(text) {
    const core = await createCore();
    await ok(core.open(text));
    return core;
}
const partsOf = (text) => {
    const { root, defs } = JSON.parse(text);
    return [root, ...defs];
};
const named = (core, name) => core.read().instances.find((i) => i.name === name).id;
/** The sample with a painted wall and a loose line, so that every member of a file is in use: the core that made it, and its text. */
let made, sample;
before(async () => {
    made = await createCore();
    await ok(made.openSample());
    await ok(made.run('paint', { faces: [faceToward(made, [0, -1, 0]).id], color: '#336699' }));
    const points = [
        [30, 30, 0],
        [31, 30, 0],
    ];
    await ok(made.run('line', { points }));
    sample = made.save();
});

test("a file holds the kernel's records and their format, and names the oldest kernel that reads them", async () => {
    const data = JSON.parse(sample);
    assert.deepEqual(Object.keys(data), ['app', 'version', 'units', 'requires', 'root', 'defs', 'insts']);
    assert.ok(data.defs.length > 1);
    for (const { mesh } of partsOf(sample)) assert.deepEqual(Object.keys(mesh), ['format', 'formatVersion', 'mesh']);
    assert.deepEqual(data.requires, { kernel: KERNEL_FLOOR });
    // a floor above the kernel in use would make every new file unreadable here
    const number = (release) => release.split('.').reduce((sum, n) => sum * 1000 + Number(n), 0);
    assert.ok(number(KERNEL_FLOOR) <= number(KERNEL_RELEASE), `${KERNEL_FLOOR} for ${KERNEL_RELEASE}`);
    const newer = JSON.stringify({ ...data, requires: { kernel: '99.0.0' } });
    assert.match((await made.open(newer)).message, /^A newer Plumbline saved this file\./);
});

test('a loose line drawn and erased on a reopened model leaves no trace in the file', async () => {
    const core = await reopened(sample);
    const points = [
        [47.123457, 48.234561, 1.345671],
        [49.456713, 50.567131, 2.671313],
    ];
    const found = () =>
        points.flat().filter((n) => core.save().includes(String(n)) || core.save().includes(String(-n)));
    const { edges } = await ok(core.run('line', { points }));
    assert.deepEqual(found(), points.flat(), 'while it is there, the file has its corners');
    await ok(core.run('erase', { entities: edges }));
    assert.deepEqual(found(), []);
    assert.equal(core.save(), sample);
});

// The kernel keeps such a line as an unused surface record, and offers no way to drop it (D011, non-goals). When this test
// fails because less remains, correct what README.md, CHANGELOG.md and docs/architecture/README.md say of it.
test('a line that divided or closed a face leaves its place in the file when it is erased', async () => {
    const drawn = await createCore();
    await box(drawn, 0, 0, 10, 10, 8);
    const before = drawn.save();
    const unused = (core) => partsOf(core.save())[0].mesh.mesh.carriers.filter((c) => c.ghost && c.kind === 'line');
    const passes = ({ point, direction }, p) => {
        const d = p.map((v, i) => v - point[i]),
            along = d.reduce((sum, v, i) => sum + v * direction[i], 0);
        return Math.hypot(...d.map((v, i) => v - along * direction[i])) < 1e-9;
    };
    const cases = {
        divided: [ft(1.1, 0, 8), ft(1.7, 10, 8)],
        closed: [ft(17, 18, 0), ft(19, 15, 0), ft(18, 19, 0), ft(17, 18, 0)],
    };
    for (const [name, points] of Object.entries(cases)) {
        const core = await reopened(before),
            had = unused(core).length;
        const { edges } = await ok(core.run('line', { points }));
        assert.equal(core.faces().length, 7, `${name}: one face more than the box`);
        await ok(core.run('erase', { entities: edges }));
        const { faceCount, edgeCount } = core.read().definitions[0].counts;
        assert.deepEqual([faceCount, edgeCount], [6, 12], `${name}: the box alone is left`);
        for (const left of [unused(core), unused(await reopened(core.save()))]) {
            assert.equal(left.length, had + points.length - 1, `${name}: a record for each line`);
            for (const [i, end] of points.slice(1).entries())
                assert.ok(
                    left.some((c) => passes(c, points[i]) && passes(c, end)),
                    `${name}: line ${i + 1}`,
                );
        }
    }
});

test('a push and a push back, many times, do not make a file grow', async () => {
    const drawn = await createCore();
    await box(drawn, 0, 0, 4, 4, 3);
    const before = drawn.save(),
        core = await reopened(before);
    // the kernel writes its surface records in another order after a push, so the text is not the same
    const records = (text) =>
        Object.values(partsOf(text)[0].mesh.mesh).map((table) => table.map((r) => JSON.stringify(r)).sort());
    for (let i = 0; i < 40; i++)
        await ok(core.run('push', { face: faceToward(core, UP).id, distance: i % 2 ? -FT : FT }));
    assert.deepEqual(records(core.save()), records(before));
    assert.equal(core.save().length, before.length);
});

/** One edit of each kind that a file shows, each on what the ones before it left. */
const EDITS = {
    push: (core) => core.run('push', { face: faceToward(core, UP).id, distance: FT }),
    circle: (core) => core.run('circle', { center: [40, 40, 0], radius: 1, normal: UP }),
    offset(core) {
        const { definition, id } = core.read().instances.find((i) => i.name === 'Porch deck');
        return core.run('inset', { face: faceToward(core, UP, definition).id, distance: 0.1, inside: id });
    },
    copy: (core) => core.run('transform', { instances: [named(core, 'Post')], matrix: moveBy(1.5, 0, 0), copy: true }),
    'make unique': (core) => core.run('makeUnique', { instance: named(core, 'Post') }),
    rename: (core) => core.run('rename', { instance: named(core, 'Post'), name: 'Pfosten' }),
    rectangle: (core) => core.run('rectangle', { corners: level(60, 60, 64, 64) }),
    'make group': (core) =>
        core.run('makeGroup', {
            faces: core
                .faces()
                .slice(-1)
                .map((f) => f.id),
        }),
    'erase a wall': (core) => core.run('erase', { entities: [faceToward(core, [0, -1, 0]).id] }),
    'erase a group': (core) => core.run('erase', { instances: [named(core, 'Porch deck')] }),
};
test('an unchanged model gives the same file: twice, after undo and redo, and after a reload', async () => {
    for (const core of [made, await reopened(sample)])
        for (const [name, edit] of Object.entries(EDITS)) {
            const before = core.save();
            assert.equal(core.save(), before, `twice, before ${name}`);
            await ok(edit(core));
            const after = core.save();
            assert.notEqual(after, before, name);
            await ok(core.undo());
            assert.equal(core.save(), before, `${name}, undone`);
            await ok(core.redo());
            assert.equal(core.save(), after, `${name}, redone`);
            assert.equal((await reopened(after)).save(), after, `${name}, in another session`);
        }
});

test('a union gives the same file after undo and redo, and after a reload', async () => {
    const core = await createCore();
    const kept = await boxGroup(core, 0, 0, 4, 4, 4),
        other = await boxGroup(core, 2, 2, 6, 6, 6),
        before = core.save();
    await ok(core.run('boolean', { kind: 'unite', instance: kept, other }));
    const after = core.save();
    await ok(core.undo());
    assert.equal(core.save(), before);
    await ok(core.redo());
    assert.equal(core.save(), after);
    assert.equal((await reopened(after)).save(), after);
});

test('every record of a file from an earlier release is in the file that is saved after it was opened', async () => {
    for (const file of frozen) {
        const old = readFileSync(file.path, 'utf8'),
            text = (await reopened(old)).save(),
            // a later kernel may add records and members, but what was there stays
            holds = file.kernel === KERNEL_RELEASE ? assert.deepEqual : assert.partialDeepStrictEqual;
        holds(
            partsOf(text).map((p) => p.mesh.mesh),
            partsOf(old).map((p) => p.mesh.mesh),
            file.name,
        );
        assert.equal((await reopened(text)).save(), text, `${file.name}, saved again`);
    }
});

test('the first release opens a file that is saved today, with everything in it', async () => {
    const core = await reopened(sample),
        { root, defs, insts } = deserializeDoc(JSON.parse(sample));
    const now = core.read();
    assert.deepEqual(
        [['root', 'root', root], ...[...defs.values()].map((d) => [d.id, d.name, d.part])].map(([id, name, part]) => ({
            id,
            name,
            counts: part.q.counts(),
            bounds: part.q.bounds(),
            volume: part.q.massProperties()?.volume ?? null,
            closed: part.q.bodies().map((b) => b.closed),
            solids: part.q.bodies().filter((b) => b.closed).length, // the first release does not tell them apart
            loosePoints: part.q.bodies().filter((b) => !b.edgeIds.length).length,
            problems: K.validate(part.model).problems.length,
            paint: [...part.colors],
        })),
        now.definitions.map((d) => ({
            ...d,
            paint: core
                .faces(d.id)
                .filter((f) => f.color)
                .map((f) => [f.id, f.color]),
        })),
    );
    assert.deepEqual(
        insts.map((i) => [i.id, i.defId, i.matrix.elements]),
        now.instances.map((i) => [i.id, i.definition, i.matrix]),
    );
    assert.ok(now.instances.length === 8 && [...root.colors.values()].includes('#336699'));
});
