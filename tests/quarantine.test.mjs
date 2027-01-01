// The quarantine at work (D005), in a copy with tests of its own: the gate skips the listed tests and counts them,
// it takes no other skipped test, and `node tests/quarantine.mjs` runs only the listed ones. An entry names one test.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { checkQuarantine } from './quarantine.mjs';

const root = path.join(import.meta.dirname, '..');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'quarantine-'));
after(() => fs.rmSync(copy, { recursive: true, force: true }));
for (const name of ['build', 'tests', 'package.json', 'playwright.config.mjs'])
    fs.cpSync(path.join(root, name), path.join(copy, name), {
        recursive: true,
        filter: (from) => !/\.(?:spec|test)\.mjs$/.test(from),
    });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
const write = (name, text) => fs.writeFileSync(path.join(copy, name), text);

const SPEC = 'tests/scenarios/plain.spec.mjs',
    NODE = 'tests/plain.test.mjs';
write(
    SPEC,
    `import { test as full } from './app.mjs';
// Opens no page, so that it also runs where no browser is installed, as in the job that runs the Node tests.
const test = full.extend({ violations: [async ({}, use) => use([]), { auto: true }] });
test('steady', { tag: '@core' }, () => {});
test('shaky (1 of 2)', () => { throw new Error('shaky'); });
test('shaky (1 of 2) or not', () => {});
`,
);
write('tests/scenarios/count.json', JSON.stringify({ core: 1, files: { 'plain.spec.mjs': 3 } }));
write(
    NODE,
    `import test from 'node:test';
test('steady', () => {});
test('shaky #1', () => { throw new Error('shaky'); });
test('shaky #1 or not', () => {});
`,
);

function run(...args) {
    const { NODE_TEST_CONTEXT, GITHUB_OUTPUT, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync(process.execPath, args, {
        cwd: copy,
        encoding: 'utf8',
        env: { ...env, PLUMBLINE_ROOT: copy }, // nothing is built
    });
    return { status, out: stdout + stderr };
}
const quarantine = (...entries) => write('tests/quarantine.json', JSON.stringify(entries));
const browserTests = (...args) =>
    run('node_modules/@playwright/test/cli.js', 'test', '--add-reporter=./tests/scenarios/count.mjs', ...args);
const shaky = { file: SPEC, title: 'shaky (1 of 2)', issue: 7 },
    shakyInNode = { file: NODE, title: 'shaky #1', issue: 8 };

test('a browser test in quarantine is skipped and counted, and one like it is not', () => {
    quarantine();
    const before = browserTests();
    assert.equal(before.status, 1, before.out);
    assert.match(before.out, /1 failed/);

    quarantine(shaky);
    const { status, out } = browserTests();
    assert.equal(status, 0, out);
    assert.match(out, /1 skipped/);
    assert.match(out, /3 passed/); // `steady` runs in both projects

    // a test that is lost is still missed
    write('tests/scenarios/count.json', JSON.stringify({ core: 1, files: { 'plain.spec.mjs': 4 } }));
    const lost = browserTests();
    write('tests/scenarios/count.json', JSON.stringify({ core: 1, files: { 'plain.spec.mjs': 3 } }));
    assert.equal(lost.status, 1, lost.out);
    assert.match(lost.out, /plain\.spec\.mjs has 3 tests, and count\.json says 4/);
});

test('a browser test is found in a folder behind a link, too', () => {
    const link = `${copy}-link`;
    after(() => fs.rmSync(link));
    fs.symlinkSync(copy, link, 'junction');
    quarantine(shaky);
    assert.deepEqual(checkQuarantine(link), []);
});

test('any other test that does not run fails the count, as before', () => {
    const source = fs.readFileSync(path.join(copy, SPEC), 'utf8');
    quarantine(shaky);
    write(SPEC, source.replace("test('shaky (1 of 2) or not', ", "test.skip('shaky (1 of 2) or not', "));
    const { status, out } = browserTests();
    write(SPEC, source);
    assert.equal(status, 1, out);
    const missed = out.split('\n').filter((l) => l.includes('Did not run: '));
    assert.equal(missed.length, 1, out);
    assert.match(missed[0], /shaky \(1 of 2\) or not$/);
});

test('a Node test in quarantine is not run, and one like it is', () => {
    quarantine();
    assert.equal(run('tests/run-node.mjs').status, 1);
    quarantine(shakyInNode);
    const { status, out } = run('tests/run-node.mjs', '--test-reporter=tap');
    assert.equal(status, 0, out);
    assert.match(out, /# pass 2\n/);
    assert.match(out, /^Not run, in quarantine: tests\/plain\.test\.mjs: "shaky #1", issue 8$/m);
});

// one entry for a whole suite would skip every test in it, and make nothing of the limit of five
test('an entry names one Node test, also one in a suite, and never the suite', () => {
    const file = 'tests/suites.test.mjs';
    write(
        file,
        `import test, { describe } from 'node:test';
describe('suite', () => {
    test('one', () => {});
    test('twin', () => { throw new Error('shaky'); });
    describe('deep', () => { test('three', () => {}); });
});
describe('another', () => { test('twin', () => {}); });
`,
    );
    const suite = ` it is a suite in ${file}: give the title of one test in it`;
    /** @type {[string, string][]} */
    const entries = [
        ['one', ''],
        ['suite twin', ''],
        ['suite deep three', ''],
        ['twin', ` ${file} has 2 tests with this title`],
        ['suite', suite],
        ['suite deep', suite],
        ['', ' an entry has a "file", a "title" and an "issue", and nothing else'],
    ];
    for (const [title, wrong] of entries) {
        quarantine({ file, title, issue: 9 });
        assert.deepEqual(
            checkQuarantine(copy).map((e) => e.message),
            wrong ? [`quarantine: "${title}":${wrong}`] : [],
        );
    }

    quarantine(shakyInNode, { file, title: 'suite twin', issue: 9 });
    const { status, out } = run('tests/run-node.mjs', '--test-reporter=tap');
    fs.rmSync(path.join(copy, file));
    assert.equal(status, 0, out);
    assert.deepEqual(out.match(/# pass \d+/g), ['# pass 2', '# pass 3']);
});

test('the nightly run plays the tests in quarantine, and no other', () => {
    quarantine(shaky, shakyInNode);
    const { status, out } = run('tests/quarantine.mjs');
    assert.equal(status, 1, out);
    assert.match(out, /Running 1 test using 1 worker/);
    assert.match(out, /# tests 1\n/);
    assert.match(out, /2 tests in quarantine, 2 failed\./);
    quarantine();
    assert.equal(run('tests/quarantine.mjs').status, 0);
});
