// The seam itself. This file goes when app.js does; the tests beside it stay (D005).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { box, boxGroup, everything } from './helpers.mjs';
import { createCore, wantedSections } from './seam.mjs';

const app = fs.readFileSync(new URL('../../app.js', import.meta.url), 'utf8');

test('the seam takes sections 1 to 5 and 13 of app.js, each on its own lines', () => {
    const lines = app.split('\n'),
        kept = wantedSections(app);
    assert.equal(kept.length, lines.length);
    const lineOf = (text) => lines.findIndex((l) => l.startsWith(text));
    for (const text of [
        'const FT =',
        'function parseLength(',
        'class Part ',
        'const ops = {',
        'async function buildSample(',
    ])
        assert.equal(kept[lineOf(text)], lines[lineOf(text)]);
    for (const text of ['import { K', 'const canvas =', 'const AUTOSAVE_KEY =', 'async function openApplication('])
        assert.equal(kept[lineOf(text)], '', text);
});

test('the seam fails when a banner is missing, renamed or out of order', () => {
    const banner = (n) => app.split('\n').find((l) => new RegExp(`^/\\* ─+ ${n}\\. `).test(l));
    for (const n of [1, 2, 3, 4, 5, 6, 13, 14])
        assert.throws(
            () => wantedSections(app.replace(banner(n), '')),
            /app\.js: .*section \d+/,
            `without banner ${n}`,
        );
    assert.throws(
        () => wantedSections(app.replace(banner(3), banner(3).replace('Document', 'Storage'))),
        /section 3 should be "Document", but it is "Storage"/,
    );
    assert.throws(() => wantedSections(''), /section 1 should be "Small helpers", but it is missing/);
});

test('two cores do not share a document', async () => {
    const one = await createCore(),
        two = await createCore(),
        empty = everything(two);
    await box(one, 0, 0, 4, 4, 4);
    assert.equal(one.read().definitions[0].counts.faceCount, 6);
    assert.deepEqual(everything(two), empty);
    assert.deepEqual(two.history(), { undo: [], redo: [] });
});

test('a refusal keeps its message when the operation refuses before it starts an edit', async () => {
    const core = await createCore();
    const inside = await boxGroup(core, 0, 0, 4, 4, 4);
    const [{ id }] = core.faces(core.read().instances[0].definition);
    assert.deepEqual(await core.run('makeGroup', {}), { ok: false, message: 'Select faces or edges to group first.' });
    assert.deepEqual(await core.run('makeGroup', { faces: [id], inside }), {
        ok: false,
        message: 'Groups inside groups are not supported. Leave this group first.',
    });
});

test('an error that is not a refusal is thrown, so that no test takes it for one', async () => {
    const core = await createCore();
    await assert.rejects(core.run('line', { points: null }), TypeError);
    await assert.rejects(core.run('transform', { instances: [], entities: 5, matrix: [] }), TypeError);
});
