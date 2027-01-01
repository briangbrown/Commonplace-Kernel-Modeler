// No browser test gets lost: Playwright finds as many in each file as tests/scenarios/count.json says (D005).
// It only lists them, so this needs no browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { LIMITS, limitOf } from './scenarios/engines.mjs';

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

const CONFIGS = {
    'playwright.config.mjs': ['full', 'small'],
    'playwright.engines.mjs': ['firefox', 'webkit', 'firefox-core', 'webkit-core'],
};
const ENTRIES = Object.entries(CONFIGS);

test('Playwright finds the browser tests that count.json counts, in every engine', () => {
    for (const [config] of ENTRIES) countIsRight('--config', config);
});

test('one project alone is counted without the other', () => {
    for (const [config, projects] of ENTRIES)
        for (const name of projects) countIsRight('--config', config, `--project=${name}`);
});

test('a project that is lost from the configuration fails the count', (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'count-'));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    for (const [config, projects] of ENTRIES)
        for (const lost of projects) {
            const file = path.join(folder, config);
            fs.writeFileSync(
                file,
                `import config from ${JSON.stringify(pathToFileURL(path.join(root, config)))};
            export default { ...config, reporter: 'list', testDir: ${JSON.stringify(path.join(root, 'tests/scenarios'))}, projects: config.projects.filter((p) => p.name !== '${lost}') };`,
            );
            const { status, says, all } = count('--config', file);
            assert.equal(status, 1, all);
            assert.match(says, new RegExp(`The project ${lost} has no tests\\.`));
        }
});

test('every test that an engine leaves out is a limit that the documents name, and no limit is left over', () => {
    const args = [
            '--list',
            '--reporter=json',
            '--config',
            'playwright.engines.mjs',
            '--project=firefox',
            '--project=webkit',
        ],
        listing = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', ...args], {
            cwd: root,
            encoding: 'utf8',
            maxBuffer: Infinity,
        });
    const specs = (suite) => [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(specs)];
    // this list gives a tag without its @
    const tests = JSON.parse(listing.stdout)
        .suites.flatMap(specs)
        .map(({ file, title, tags }) => ({ file, title, tags: tags.map((tag) => `@${tag}`) }));
    const used = ['firefox', 'webkit'].flatMap((engine) =>
        tests
            .map((each) => limitOf(engine, each))
            .filter(Boolean)
            .map(({ limit }) => `${limit}: ${engine}`),
    );
    assert.deepEqual(
        [...new Set(used)].sort(),
        LIMITS.flatMap(({ limit, engines }) => engines.map((engine) => `${limit}: ${engine}`)).sort(),
    );
    const [, table] = fs
        .readFileSync(path.join(root, 'docs/limitations/browsers-and-devices.md'), 'utf8')
        .split('## What is not tested in every engine\n');
    const rows = [...table.split('\n## ')[0].matchAll(/^\| ([^|]+) \| ([^|]+) \|/gm)]
        .slice(2)
        .map(([, limit, engines]) => `${limit}: ${engines}`);
    assert.deepEqual(
        rows,
        LIMITS.map(
            ({ limit, engines }) =>
                `${limit}: ${engines.map((e) => ({ firefox: 'Firefox', webkit: 'WebKit' })[e]).join(', ')}`,
        ),
    );
});
