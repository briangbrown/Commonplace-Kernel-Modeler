// The early warning: what our tests say of the kernel's newest code, in one issue (D003). No kernel is built here.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { incomplete, LEFT_OUT, place, report, unbuilt } from '../build/early-warning.mjs';
import { BOT, runOnGitHub } from './on-github.mjs';

const SOURCE = "The kernel's main at abc of 2027-01-02.",
    TITLE = "What the kernel's newest code would change",
    [VERSIONS] = Object.keys(LEFT_OUT);

test('the report names each test that failed, with the first lines of its message', () => {
    const { text, found } = report(SOURCE, '0.2.2', {
        failed: [
            { title: VERSIONS, message: 'kernel is at 0.2.1-pre.0' },
            { title: 'the names', message: `\n${Array.from({ length: 10 }, (_, i) => `name ${i}`).join('\n')}` },
            { title: 'a request', message: "\u001b[31mNow: 1\u001b[39m\nThe gap is closed.\n\n'closed' !== 'open'\n" },
            { title: 'a long line', message: 'x'.repeat(1000) },
        ],
        passed: 95,
        skipped: ['mcp-cancel: kernel-mcp is not installed'],
    });
    assert.equal(found, true);
    const names = Array.from({ length: 8 }, (_, i) => `    name ${i}`).join('\n');
    assert.deepEqual(text.split('\n\n'), [
        SOURCE,
        'Tests that fail on this code, and not on kernel 0.2.2: 3. Nothing is to be done before a release. docs/runbooks/upgrading-the-kernel.md then says what to do about each.',
        `the names\n${names}\n    ... and 2 more lines`,
        'a request\n    Now: 1\n    The gap is closed.',
        `a long line\n    ${'x'.repeat(300)}...`,
        'Tests that pass: 95.',
        'Not run:\n    mcp-cancel: kernel-mcp is not installed',
        `Left out, because the version on the kernel's main is that of no release: "${VERSIONS}".`,
    ]);
});

test('requests that are built upstream are told in one paragraph, and so are refusal codes that changed alike', () => {
    const codes = (verb, added) => ({
            title: `refusal codes of ${verb}`,
            message: `changes in the refusal codes of ${verb}, to look at: added ${added}, removed none`,
        }),
        request = (title) => ({ title, message: 'Now:    1\nWanted: 1\nThe gap is closed.' });
    const { text } = report(SOURCE, '0.2.2', {
        failed: [
            codes('draw.line', 'canceled'),
            codes('unite', 'unknown-body'),
            codes('move', 'canceled'),
            request('section (Built upstream)'),
            request('mirror (Not asked for)'),
            request('kernel-version (Built upstream)'),
            { title: 'sweep (Built upstream)', message: 'The gap is still open.' },
        ],
        passed: 1,
        skipped: [],
    });
    assert.deepEqual(text.split('\n\n').slice(2, -1), [
        'refusal codes of draw.line, move\n    changes in the refusal codes of each, to look at: added canceled, removed none',
        'refusal codes of unite\n    changes in the refusal codes of each, to look at: added unknown-body, removed none',
        'mirror (Not asked for)\n    Now:    1\n    Wanted: 1\n    The gap is closed.',
        'sweep (Built upstream)\n    The gap is still open.',
        'Requests that this code answers, as docs/architecture/kernel-requests.md expects: section, kernel-version.',
    ]);
});

test('a run in which only the versions differ has nothing to tell, and says so', () => {
    const { text, found } = report(SOURCE, '0.2.2', {
        failed: [{ title: VERSIONS, message: 'kernel is at 0.2.1-pre.0' }],
        passed: 128,
        skipped: [],
    });
    assert.equal(found, false);
    assert.match(text, /\n\nNothing failed\. This code changes nothing that Plumbline tests on kernel 0\.2\.2\.\n\n/);
});

test('only the test that compares versions is left out, and it exists', () => {
    const suite = fs.readFileSync(path.join(import.meta.dirname, 'contract.test.mjs'), 'utf8');
    assert.deepEqual(Object.keys(LEFT_OUT), [VERSIONS]);
    assert.ok(suite.includes(`test('${VERSIONS}', () => {\n    none(\n        versionProblems(`));
});

test('a build that fails is told with its last lines', () => {
    const log = Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n');
    const { text, found } = unbuilt(SOURCE, `${log}\n`);
    assert.equal(found, true);
    assert.ok(
        text.startsWith(`${SOURCE}\n\nIt could not be built, so nothing was tested. The last lines:\n\nline 20\n`),
        text,
    );
    assert.ok(text.endsWith('\nline 49'), text);
});

/** A project with installed packages, and a kernel's project with built ones, each with its dependencies. */
function projects(t, installed, built) {
    const at = fs.mkdtempSync(path.join(os.tmpdir(), 'early-warning-')),
        put = (folder, manifest) => {
            fs.mkdirSync(path.join(at, folder), { recursive: true });
            fs.writeFileSync(path.join(at, folder, 'package.json'), JSON.stringify(manifest));
        };
    t.after(() => fs.rmSync(at, { recursive: true }));
    put('project', {
        dependencies: { [`${SCOPE}kernel`]: '1.0.0', [`${SCOPE}kernel-step`]: '1.0.0', zod: '1.0.0' },
        devDependencies: { 'kernel-floor': '0.1.0' },
    });
    for (const name of installed) put(`project/node_modules/${name}`, { name, version: 'installed' });
    for (const [name, dependencies] of Object.entries(built))
        put(`kernel/dist-${name}`, { name: SCOPE + name, version: 'built', dependencies });
    return at;
}

/** What is installed after place(), and what place() misses. */
function placed(t, installed, built) {
    const at = projects(t, installed, built),
        missing = place(path.join(at, 'kernel'), path.join(at, 'project')),
        modules = path.join(at, 'project/node_modules');
    const found = Object.fromEntries(
        fs
            .globSync('{*,@*/*}/package.json', { cwd: modules })
            .sort()
            .map((file) => {
                assert.ok(!fs.lstatSync(path.join(modules, path.dirname(file))).isSymbolicLink(), file);
                const { name, version } = JSON.parse(fs.readFileSync(path.join(modules, file), 'utf8'));
                return [name.replace(SCOPE, ''), version];
            }),
    );
    return { found, missing };
}
const SCOPE = '@commonplace-technologies/',
    INSTALLED = [`${SCOPE}kernel`, `${SCOPE}kernel-step`, 'kernel-floor', 'zod'],
    BUILT = { kernel: {}, 'kernel-step': {}, 'kernel-obj': {}, 'kernel-ifc': {} };

test('the built packages replace ours as copies, and the server for agents comes with what it needs', (t) => {
    const needs = { [`${SCOPE}kernel`]: '1', [`${SCOPE}kernel-obj`]: '1', zod: '1' };
    const { found, missing } = placed(t, INSTALLED, { ...BUILT, 'kernel-mcp': needs });
    assert.deepEqual(missing, []);
    assert.deepEqual(found, {
        kernel: 'built',
        'kernel-mcp': 'built',
        'kernel-obj': 'built',
        'kernel-step': 'built',
        'kernel-floor': 'installed',
        zod: 'installed',
    });
});

test('the server for agents is left out when it needs a package that is not installed', (t) => {
    const { found, missing } = placed(t, INSTALLED, {
        ...BUILT,
        'kernel-mcp': { [`${SCOPE}kernel-obj`]: '1' },
        'kernel-obj': { express: '1' },
    });
    assert.deepEqual(missing, []);
    assert.deepEqual([found['kernel-mcp'], found['kernel-obj'], found.kernel], [undefined, undefined, 'built']);
});

test('a package that the kernel no longer has does not stay installed', (t) => {
    assert.equal(placed(t, INSTALLED, { kernel: {} }).found['kernel-step'], undefined);
});

test('a package that the kernel newly needs is put in place when it is built, and is told when it is not installed', (t) => {
    const { found, missing } = placed(t, INSTALLED, {
        ...BUILT,
        kernel: { zod: '1', [`${SCOPE}kernel-math`]: '1', helper: '1' },
        'kernel-math': { 'other-helper': '1' },
    });
    assert.equal(found['kernel-math'], 'built');
    assert.deepEqual(missing, ['helper', 'other-helper']);
    assert.deepEqual(incomplete(SOURCE, missing), {
        text: `${SOURCE}\n\nThe kernel needs packages that are not installed here, so nothing was tested: helper, other-helper.`,
        found: true,
    });
});

// The two test files of a made-up project: one that looks at the kernel in place, and one that breaks down.
const TESTS = {
    'contract.test.mjs': `import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
describe('a group, which is no test', () => {
    test('a good test', () => assert.match(fs.readFileSync('node_modules/${SCOPE}kernel/package.json', 'utf8'), /"built"/));
    test('a bad test', () => assert.fail('MeshHistory is gone'));
});
test('a test for later', { skip: 'not yet' }, () => assert.fail());
`,
    'kernel-requests.test.mjs': "throw new TypeError('no such function');\n",
};

/** Runs the script itself in a made-up project, and answers what it hands to the next job. */
function handedOver(t, built, { outcome = 'success', log = '', tests = {} } = {}) {
    const at = projects(t, INSTALLED, built),
        project = path.join(at, 'project'),
        output = path.join(at, 'output'),
        who = ['-c', 'user.name=A', '-c', 'user.email=a@example.invalid'],
        // without the settings of whoever runs the tests
        alone = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' },
        git = (...args) => execFileSync('git', [...who, ...args], { cwd: path.join(at, 'kernel'), env: alone });
    for (const folder of ['build', 'tests']) fs.mkdirSync(path.join(project, folder));
    for (const file of ['early-warning.mjs', 'issue.mjs'])
        fs.copyFileSync(path.join(import.meta.dirname, '../build', file), path.join(project, 'build', file));
    for (const [name, text] of Object.entries({ ...TESTS, ...tests }))
        fs.writeFileSync(path.join(project, 'tests', name), text);
    fs.writeFileSync(path.join(at, 'log'), log);
    git('init', '--quiet');
    git('commit', '--quiet', '--allow-empty', '--message', 'The newest code');
    // inside a test, Node's runner starts no other tests
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    const { status, stderr } = spawnSync(process.execPath, ['build/early-warning.mjs', '../kernel', '../log'], {
        cwd: project,
        encoding: 'utf8',
        env: { ...env, BUILT: outcome, GITHUB_OUTPUT: output },
    });
    assert.equal(status, 0, stderr);
    const lines = fs.readFileSync(output, 'utf8').trimEnd().split('\n');
    return Object.fromEntries(lines.map((line) => [line.split('=')[0], JSON.parse(line.slice(line.indexOf('=') + 1))]));
}

test('the script runs both test files on the built kernel, and hands over what failed', (t) => {
    const { report: text, found } = handedOver(t, BUILT);
    assert.equal(found, 'yes');
    assert.match(
        text,
        /^The kernel's main at [0-9a-f]{40} of \d{4}-\d\d-\d\d\.\n\nTests that fail on this code, .*: 2\. /,
    );
    assert.ok(text.includes('\n\na bad test\n    MeshHistory is gone\n\n'), text);
    assert.match(
        text,
        /\n\ntests\/kernel-requests\.test\.mjs broke down\n(?: {4}.*\n)* {4}TypeError: no such function\n/,
    );
    assert.ok(text.endsWith('\n\nTests that pass: 1.\n\nNot run:\n    a test for later: not yet'), text);
});

test('the script tests nothing when the build failed, and hands over the end of its log, whatever that holds', (t) => {
    const { report: text, found } = handedOver(t, BUILT, {
        outcome: 'failure',
        log: `${`\u0001${'€'.repeat(50_000)}\n`.repeat(50)}error: the reason\n`,
    });
    assert.equal(found, 'yes');
    assert.match(text, /\n\nIt could not be built, so nothing was tested\. /);
    assert.ok(text.endsWith(`\n${'€'.repeat(299)}...\nerror: the reason`), text.slice(-400));
});

test('the script hands over no more than one variable holds', (t) => {
    const failing = `import { test } from 'node:test';
for (let i = 0; i < 500; i++) test(\`\${i}\u0001\`, () => { throw new Error('€'.repeat(5_000)); });
`;
    const { report: text } = handedOver(t, BUILT, { tests: { 'contract.test.mjs': failing } });
    assert.ok(text.endsWith('The log of the job has it.'), text.slice(-100));
    assert.ok(!text.includes('\u0001'));
    assert.ok(Buffer.byteLength(JSON.stringify(text)) < 131_072);
});

test('the script tests nothing when a package is missing', (t) => {
    const { report: text, found } = handedOver(t, { ...BUILT, kernel: { helper: '1' } });
    assert.equal(found, 'yes');
    assert.ok(
        text.endsWith('\n\nThe kernel needs packages that are not installed here, so nothing was tested: helper.'),
        text,
    );
});

const HOSTILE = 'a test\n````\n@someone closes #1 <b>bold</b>',
    given = (found) => ({ REPORT: JSON.stringify(HOSTILE), FOUND: found ? '"yes"' : '' }),
    tell = (t, found, issues) => runOnGitHub(t, 'early-warning-issue.mjs', given(found), issues),
    OPEN = { number: 77, title: TITLE, user: BOT },
    BY_SOMEONE = { number: 9, title: TITLE, user: { login: 'someone' } };

test('a run that found something opens an issue, in which nothing of the report is markup', async (t) => {
    const { printed, written } = await tell(t, true, [BY_SOMEONE]);
    assert.equal(printed, 'Opened issue 501.');
    const [{ how, to, title, body }] = written;
    assert.deepEqual([written.length, how, to, title], [1, 'POST', '/repos/owner/name/issues', TITLE]);
    assert.ok(body.includes('(https://github.example/owner/name/actions/runs/42)'), body);
    assert.ok(body.endsWith(`\n\n\`\`\`\`\`text\n${HOSTILE}\n\`\`\`\`\``), body);
});

test('the text of the open issue is replaced, whether the run found something or not', async (t) => {
    for (const found of [true, false]) {
        const { printed, written } = await tell(t, found, [BY_SOMEONE, OPEN]);
        assert.equal(printed, 'Replaced the text of issue 77.');
        assert.deepEqual(
            written.map((w) => [w.how, w.to, w.title]),
            [['PATCH', '/repos/owner/name/issues/77', undefined]],
        );
        assert.ok(written[0].body.includes(HOSTILE));
    }
});

test('a run that found nothing opens no issue', async (t) => {
    const { printed, written } = await tell(t, false, [BY_SOMEONE]);
    assert.deepEqual([printed, written], ['Nothing to tell, and no issue is open.', []]);
});
