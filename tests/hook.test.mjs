// The browser tests reach the application through the test hook alone (D005), so that moving
// code does not break them. This reads the source of every file in tests/ that opens a page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/** The members of the interface TestHook in docs/designs/D005-quality-engineering.md. `stats` comes with D007-2. */
const HOOK = [
    'ready',
    'idle',
    'drawn',
    'read',
    'session',
    'screenOf',
    'run',
    'open',
    'save',
    'export',
    'view',
    'problems',
    'errors',
];
/** Without a page there is no `window.plumbline`, and the word is only a name or a part of a path. */
const opensAPage = (file, source) =>
    file.startsWith(`scenarios${path.sep}`) || /['"](?:@playwright\/test|playwright(?:-core)?)['"]/.test(source);
/** Names of files, of stored data and of the product that only look like the object, and the question whether it is there. */
const NAMES =
    /'plumbline' in window|\w+\.plumbline\.json|(?:app|product): 'plumbline'|solid plumbline|plumbline\.prefs|plumbline\.autosave\.v1/g;

/** Every use of `plumbline` that is not `plumbline.<member of the hook>`: another member, an alias, an index, a destructuring. */
function outsideTheHook(source) {
    const uses = source.replace(NAMES, '').matchAll(/(?<![\w$-])plumbline(?![\w$-])(?:\s*\.\s*(\w+))?(?=(.{0,20}))/g);
    return [...uses].filter(([, member]) => !HOOK.includes(member)).map(([use, , rest]) => use + rest);
}

test('no test uses window.plumbline outside the test hook', () => {
    const folder = import.meta.dirname;
    const files = fs
        .readdirSync(folder, { recursive: true })
        .filter((f) => /\.[mc]?[jt]s$/.test(f) && f !== path.basename(import.meta.filename))
        .map((file) => ({ file, source: fs.readFileSync(path.join(folder, file), 'utf8') }))
        .filter(({ file, source }) => opensAPage(file, source));
    assert.ok(
        files.some(({ file }) => file === path.join('scenarios', 'app.mjs')),
        files.map(({ file }) => file).join(),
    );
    assert.deepEqual(
        files.flatMap(({ file, source }) => outsideTheHook(source).map((use) => `tests/${file}: ${use}`)),
        [],
    );
});

test('that check finds every way around the hook', () => {
    for (const bad of [
        'plumbline.doc.root',
        'window.plumbline.ops',
        'const p = plumbline;',
        'const { doc } = plumbline;',
        "plumbline['doc']",
        'plumbline?.state',
        'plumbline.reading()',
        'f(plumbline)',
        '{ app: plumbline }',
    ])
        assert.equal(outsideTheHook(`plumbline.read(), ${bad}`).length, 1, bad);
    for (const good of [
        'plumbline.read()',
        'window.plumbline.session().tool',
        "'model.plumbline.json'",
        "{ app: 'plumbline' }",
        "localStorage.getItem('plumbline.prefs')",
    ])
        assert.deepEqual(outsideTheHook(good), [], good);
});

test('a test that takes a browser from Playwright is read too', () => {
    for (const source of ["import { chromium } from 'playwright';", 'const { test } = require("@playwright/test");'])
        assert.ok(opensAPage('other.test.mjs', source), source);
    assert.ok(!opensAPage('site.test.mjs', "{ app: 'plumbline' }"));
});

test('the design lists the same members', () => {
    const design = fs.readFileSync(
        path.join(import.meta.dirname, '../docs/designs/D005-quality-engineering.md'),
        'utf8',
    );
    const members = design
        .match(/interface TestHook \{([\s\S]*?)\n\}/)[1]
        .split('\n')
        .map((l) => l.match(/^ {2}(\w+)[:(]/)?.[1])
        .filter(Boolean);
    assert.deepEqual(members.filter((m) => m !== 'stats').sort(), [...HOOK].sort());
});
