// The part of the upgrade gate that guards files (D011): the kernel release that each file asks for reads the whole file,
// and every kernel release has a file that it wrote. docs/runbooks/upgrading-the-kernel.md says what to do when this fails.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { K, KERNEL_FLOOR, KERNEL_RELEASE } from '../vendor.js';
import { floorProblems, kernelOfFloor, resaves, SAVED, unlistedMembers } from './contract/floor.mjs';
import { uses } from './contract/installed.mjs';
import { scenarios } from './contract/scenarios.mjs';
import { recorded, verbsAmong } from './contract/uses.mjs';
import { createCore } from './core/seam.mjs';
import { entry } from './fixtures/describe.mjs';
import { frozen } from './fixtures/index.mjs';

/** The kernel in the bundle, which notes what is called and keeps whole what it saves. */
const { kernel, called } = recorded({ K }),
    saves = [];
const watched = {
    ...kernel.K,
    saveModel(model) {
        saves.push(K.saveModel(model));
        return saves.at(-1);
    },
};
/** What Plumbline saves with this kernel: each scenario, and each file of an earlier release after it was opened. */
const documents = [];
before(async () => {
    const make = async (name, edits) => {
        const core = await createCore({ kernel: watched });
        await edits(core);
        documents.push({ name, text: core.save() });
    };
    for (const [name, edits] of Object.entries(scenarios)) await make(name, edits);
    for (const { name, path } of frozen)
        await make(name, async (core) => assert.ok((await core.open(readFileSync(path, 'utf8'))).ok, name));
});
const none = (sentences, then) => assert.ok(!sentences.length, `\n${[...sentences, then].join('\n')}`);
const number = (release) => release.split('.').reduce((sum, n) => sum * 1000 + Number(n), 0);

test('the oldest kernel that a file asks for reads everything that this one saves', async () => {
    const older = resaves(await kernelOfFloor(KERNEL_FLOOR, KERNEL_RELEASE, K));
    none(
        floorProblems(documents, KERNEL_FLOOR, older),
        `Raise KERNEL_FLOOR in build/vendor-entry.js, to ${KERNEL_RELEASE} at most, and run \`npm run build\`. The release is then a barrier (D006).`,
    );
});

test('the kernel saves nothing beside the members that Plumbline knows', () => {
    assert.ok(saves.length, 'the documents were saved with the kernel that notes it');
    none(
        unlistedMembers(saves),
        'Find out what it holds. If a file needs it, `recordsOf` in app.js and the reader must keep it. Then add it to SAVED in tests/contract/floor.mjs.',
    );
});

test('the scenarios call every kernel verb that app.js uses', () => {
    const verbs = verbsAmong(uses, K);
    assert.ok(verbs.length > 9, verbs.join(' '));
    assert.deepEqual(
        verbs.filter((verb) => !called.has(verb)),
        [],
        'add a scenario to tests/contract/scenarios.mjs',
    );
});

test('a frozen file was written with this kernel, and none asks for a newer one than the floor', () => {
    const files = frozen.map(({ name, path, kernel }) => ({
        name,
        kernel,
        data: JSON.parse(readFileSync(path, 'utf8')),
    }));
    none(
        // the file says it itself: the list is written by hand
        files.some(({ data }) => data.generator?.kernel === KERNEL_RELEASE)
            ? []
            : [`tests/fixtures/v1/ has no file that was saved with kernel ${KERNEL_RELEASE}.`],
        'Save one with `npm run serve`, put it there, and list it with what `node tests/fixtures/describe.mjs <file>` prints.',
    );
    for (const { name, kernel, data } of files) {
        // the oldest files do not say which kernel wrote them
        assert.equal(
            kernel,
            data.generator?.kernel ?? kernel,
            `${name}: manifest.json names another kernel than the file does. Correct the list, not the file`,
        );
        const asked = data.requires?.kernel ?? '0.0.0';
        assert.ok(number(asked) <= number(KERNEL_FLOOR), `${name} asks for ${asked}: the floor never goes down`);
    }
});

test('the entry of a new frozen file names the kernel that wrote the file, not the installed one', async (t) => {
    const folder = mkdtempSync(path.join(tmpdir(), 'plumbline-entry-')),
        file = path.join(folder, 'model.json'),
        data = JSON.parse(readFileSync(frozen.find((f) => f.name === 'without-steps.json').path, 'utf8'));
    t.after(() => rmSync(folder, { recursive: true }));
    writeFileSync(file, JSON.stringify({ ...data, generator: { ...data.generator, kernel: '0.1.9' } }));
    assert.equal(JSON.parse(`{${await entry(file)}}`)['model.json'].kernel, '0.1.9');
    writeFileSync(file, JSON.stringify({ ...data, generator: undefined }));
    await assert.rejects(entry(file), /^Error: model\.json does not say which kernel wrote it\./);
});

test('the check names what kernel 0.1.6 drops of a file from 0.2.0 (KC-3)', () => {
    const { of, models } = JSON.parse(
            readFileSync(new URL('./fixtures/resaved-by-0.1.6.json', import.meta.url), 'utf8'),
        ),
        { name, path } = frozen.find((f) => f.name === of),
        file = { name, text: readFileSync(path, 'utf8') };
    // what that kernel really saved, one model after the other
    const lost = floorProblems([file], '0.1.6', () => ({ saved: models.shift() }));
    assert.equal(models.length, 0);
    assert.deepEqual(
        lost,
        ['carriers', 'carrierOfFace', 'carrierOfHalfEdge'].map((table) => `Kernel 0.1.6 drops ${table}, in: ${of}.`),
    );
});

test('the check names a changed record, a refusal, and a member of a save that is not listed', async () => {
    const [{ name, text }] = documents,
        problems = (resave) => floorProblems([{ name, text }], '9.9.9', resave);
    assert.deepEqual(
        problems((records) => {
            records.mesh.vertices[0].position[0] += 1e-9;
            records.mesh.later = [];
            return { saved: records };
        }),
        [`Kernel 9.9.9 changes vertices, in: ${name}.`, `Kernel 9.9.9 changes later, in: ${name}.`],
    );
    assert.deepEqual(
        problems(() => ({ refused: 'newer format' })),
        [`Kernel 9.9.9 refuses a model ("newer format"), in: ${name}.`],
    );
    const many = ['a', 'b', 'c', 'd', 'e'].map((each) => ({ name: each, text }));
    assert.deepEqual(
        floorProblems(many, '9.9.9', () => ({ refused: 'no' })),
        ['Kernel 9.9.9 refuses a model ("no"), in: a; b; c; and 2 more.'],
    );
    assert.ok(saves.length >= documents.length);
    assert.deepEqual(unlistedMembers(saves), []);
    const member = ["The kernel's save has the member notes, which Plumbline would leave out of a file."];
    assert.deepEqual(unlistedMembers([...saves, { ...saves[0], notes: [] }, { notes: 1 }]), member);
    assert.deepEqual(unlistedMembers([Object.fromEntries(SAVED.map((m) => [m, null]))]), []);
});

test('a floor below the installed kernel needs that older kernel, and the check says how to get it', async () => {
    assert.equal(await kernelOfFloor(KERNEL_RELEASE, KERNEL_RELEASE, K), K);
    await assert.rejects(
        kernelOfFloor('0.0.1', KERNEL_RELEASE, K),
        /^Error: KERNEL_FLOOR is 0\.0\.1, .* `npm install --save-dev --save-exact kernel-floor@npm:@commonplace-technologies\/kernel@0\.0\.1`\.$/,
    );
});
