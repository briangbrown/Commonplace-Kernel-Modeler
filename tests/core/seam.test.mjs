// The seam itself. This file goes when app.js does; the tests beside it stay (D005).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { box, boxGroup, everything } from './helpers.mjs';
import { createCore, importsOf, wantedSections } from './seam.mjs';

const root = path.join(import.meta.dirname, '../..'),
    app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

/** The names that a text uses and does not declare, as the compiler finds them. Types in comments do not count. */
function namesMissingIn(text) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-names-'));
    fs.writeFileSync(path.join(folder, 'sections.js'), text.replace(/\/\*\*[\s\S]*?\*\//g, ''));
    const tsc = path.join(root, 'node_modules/typescript/bin/tsc'),
        options = '--checkJs --noEmit --strict false --target ES2023 --lib ES2023 --moduleDetection force --types';
    const { stdout, stderr } = spawnSync(process.execPath, [tsc, 'sections.js', ...options.split(' '), ''], {
        cwd: folder,
        encoding: 'utf8',
    });
    fs.rmSync(folder, { recursive: true });
    const found = [...stdout.matchAll(/(?:Cannot find name|for the shorthand property) '(\w+)'/g)].map(
        ([, name]) => name,
    );
    assert.ok(found.length, `the compiler found nothing: ${stdout}${stderr}`);
    return [...new Set(found)].sort();
}

test('sections 1 to 5 and 13 take nothing from the page and the later sections but these names', async () => {
    const TAKEN = {
        'from later sections, until D002-3': ['clearPreview', 'setStatus', 'syncView'],
        'from the page, and the seam gives its own': ['BUILD', 'console', 'reportError'],
        'from the page, in functions that only the page calls': ['document', 'navigator'],
    };
    // What the core may import. A name from any other file is a name of a later section, wherever that now stands.
    const allowed = /^import\b[^;]*from\s*'\.\/(?:src\/)?(?:vendor\.js|base\/[^']+|core\/[^']+)';/gm,
        imported = await importsOf(app.match(allowed).join('\n'));
    const core = wantedSections(app).join('\n'),
        why = 'this code is to become the core, which knows no page: hand the new name in, as `onDocument` does';
    assert.deepEqual(
        namesMissingIn(core).filter((name) => !(name in imported)),
        Object.values(TAKEN).flat().sort(),
        why,
    );
    assert.doesNotMatch(core, /\bglobalThis\b/, why); // the compiler knows this name, and everything is behind it
});

test('the seam finds what app.js imports, however the statement is written, and says what it cannot read', async () => {
    const MESSAGES = "'./core/formats/messages.js'";
    const ways = [`{ say as tell, sayStored }`, `{\n    say as tell,\n    sayStored,\n}`, '* as words'];
    const [line, lines, all] = await Promise.all(ways.map((names) => importsOf(`import ${names} from ${MESSAGES};\n`)));
    assert.deepEqual(Object.keys(line), ['tell', 'sayStored']);
    assert.deepEqual(lines, line);
    assert.equal(all.words.say, line.tell);
    await assert.rejects(importsOf(`import { sing } from ${MESSAGES};`), /messages\.js has no sing$/);
    await assert.rejects(
        importsOf(`import { say } from ${MESSAGES};\nimport './app.css';`),
        /the seam reads only imports/,
    );
});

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
    for (const text of ['import {', 'const canvas =', 'const AUTOSAVE_KEY =', 'async function openApplication('])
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
