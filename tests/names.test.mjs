// The names with a hash in them (D006): which changes give a file another one. What the build makes of them is in site.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { blank, fileNamed, plain, withHashes } from '../build/names.mjs';

/** The new names by the plain ones. `files` has the texts by the plain names, and `<app.js>` stands for the name of a file. */
function namesOf(files) {
    const filled = Object.entries(files).map(([name, text]) => [
        name.endsWith('.map') ? `${blank(name.slice(0, -4))}.map` : blank(name),
        text.replace(/<(.+?)>/g, (_, other) => blank(other)),
    ]);
    const made = withHashes(new Map(/** @type {any} */ (filled)));
    return {
        ...made,
        names: Object.fromEntries([...made.files.keys()].map((name) => [plain(`assets/${name}`), name])),
    };
}
const SITE = {
    'boot.js': 'import("./<app.js>")',
    'app.js': 'import "./<more.js>"; new Worker("./<worker.js>"); "<app.js>"',
    'app.js.map': '{"sourcesContent":["<worker.js>"]}',
    'more.js': 'import "./<app.js>"',
    'worker.js': 'postMessage("ready")',
    'app.css': 'p { color: red }',
};
/** Which files have another name when one file holds another text. */
function renamedBy(change) {
    const { names: before } = namesOf(SITE),
        { names: after } = namesOf({ ...SITE, ...change });
    return Object.keys(before)
        .filter((name) => before[name] !== after[name])
        .sort();
}

test('a file is named by its text and by all that it leads to', () => {
    assert.deepEqual(renamedBy({}), [], 'the same texts give the same names');
    assert.deepEqual(renamedBy({ 'app.css': 'p { color: blue }' }), ['app.css']);
    assert.deepEqual(renamedBy({ 'boot.js': 'import("./<app.js>");' }), ['boot.js']);
    assert.deepEqual(
        renamedBy({ 'worker.js': 'postMessage("Ready")' }),
        ['app.js', 'app.js.map', 'boot.js', 'more.js', 'worker.js'],
        'two files that lead to each other are renamed together',
    );
    assert.deepEqual(
        renamedBy({ 'app.js.map': '{"sourcesContent":[]}' }),
        ['app.js', 'app.js.map', 'boot.js', 'more.js'],
        'a map is kept for good too, so a new one needs a new name',
    );
});

test('the texts hold the new names, a map quotes the sources as they are, and nothing on a line moves', () => {
    const { files, named, names } = namesOf(SITE);
    assert.equal(files.get(names['boot.js']), `import("./${names['app.js']}")`);
    assert.equal(
        files.get(names['app.js']),
        `import "./${names['more.js']}"; new Worker("./${names['worker.js']}"); "${names['app.js']}"`,
    );
    assert.equal(files.get(names['app.js.map']), SITE['app.js.map'].replace('<worker.js>', blank('worker.js')));
    assert.equal(names['app.js.map'], `${names['app.js']}.map`);
    assert.equal(named(`<script src="./assets/${blank('boot.js')}">`), `<script src="./assets/${names['boot.js']}">`);
    for (const [name, hashed] of Object.entries(names))
        if (!name.endsWith('.map')) assert.equal(hashed.length, blank(name).length, hashed);
});

test('a name that the build does not make stops it', () => {
    assert.throws(
        () => namesOf({ 'boot.js': 'import("./<gone.js>")' }),
        /gone\.content-hash\.js is named, and the build/,
    );
    assert.throws(() => namesOf(SITE).named(blank('gone.css')), /gone\.content-hash\.css is named, and the build/);
});

test('a built file is found by its plain name', (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'names-'));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    const files = ['index.html', 'assets/app.3f2a9c01b7de.js', 'assets/app.0123456789ab.js.map'];
    fs.writeFileSync(path.join(folder, 'build.json'), JSON.stringify({ files: files.map((file) => ({ path: file })) }));
    for (const [name, file] of Object.entries({ 'index.html': 0, 'app.js': 1, 'app.js.map': 2 }))
        assert.equal(fileNamed(folder, name), files[file]);
    assert.throws(() => fileNamed(folder, 'app.css'), /0 files called app\.css/);
});
