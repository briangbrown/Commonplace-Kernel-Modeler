// No browser test gets lost: Playwright finds as many in each file as tests/scenarios/count.json says (D005).
// It only lists them, so this needs no browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const root = path.join(import.meta.dirname, '..');
/** What count.mjs says of the tests that Playwright lists. */
function count(...args) {
    const all = [
        'node_modules/@playwright/test/cli.js',
        'test',
        '--list',
        '--reporter=./tests/scenarios/count.mjs',
        ...args,
    ];
    const { status, stdout, stderr } = spawnSync(process.execPath, all, { cwd: root, encoding: 'utf8' });
    return { status, says: stdout.trim(), all: stdout + stderr };
}
function countIsRight(...args) {
    const { status, says, all } = count(...args);
    assert.deepEqual({ status, says }, { status: 0, says: 'The count is right.' }, all);
}

test('Playwright finds the browser tests that count.json counts', () => countIsRight());

test('one project alone is counted without the other', () => {
    for (const name of ['full', 'small']) countIsRight(`--project=${name}`);
});

test('a project that is lost from the configuration fails the count', (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'count-')),
        file = path.join(folder, 'playwright.config.mjs');
    t.after(() => fs.rmSync(folder, { recursive: true }));
    for (const lost of ['full', 'small']) {
        fs.writeFileSync(
            file,
            `import config from ${JSON.stringify(pathToFileURL(path.join(root, 'playwright.config.mjs')))};
            export default { ...config, reporter: 'list', testDir: ${JSON.stringify(path.join(root, 'tests/scenarios'))}, projects: config.projects.filter((p) => p.name !== '${lost}') };`,
        );
        const { status, says, all } = count('--config', file);
        assert.equal(status, 1, all);
        assert.match(says, new RegExp(`The project ${lost} has no tests\\.`));
    }
});
