// The seeded defects (D005) without a browser: each still fits the code and names tests that exist. And the runner tells
// every defect that the tests do not notice as they should, in a copy with an application and tests of its own.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { DEFECTS } from './defects/defects.mjs';
import { occurrences } from './defects/run.mjs';
import { listBrowserTests } from './quarantine.mjs';

const root = path.join(import.meta.dirname, '..');
/**
 * A defect that went with the code that it breaks would leave no trace, so they are listed here too: add each new one. Take one
 * out only when what it breaks is gone on purpose. The first twelve are those of the December 2026 review, and always stay.
 */
const KEPT = [
    'undo-throws',
    'refusal-keeps-earlier-steps',
    'downloads-dead',
    'step-without-groups',
    'stl-ignores-placement',
    'split-loses-paint',
    'delete-dead',
    'settings-forgotten',
    'minus-ignored',
    'rotate-snap-dead',
    'mouse-camera-dead',
    'nothing-drawn',
    'edit-unseen',
    'back-faces-white',
    'shadows-lost',
    'another-site',
    'autosave-dead',
    'replaced-without-a-copy',
    'tabs-overwrite',
    'unsaved-untold',
    'erasing-leaves-the-model',
    'untried-document',
    'update-unasked',
    'update-loses-work',
    'push-leaves-floor-open',
    'push-preview-plain',
    'floor-taken-for-a-wall',
    'copy-lies-on-the-wall',
    'floor-not-joined',
    'copied-opening-cuts-nothing',
    'deleted-opening-leaves-a-hole',
];

test('every seeded defect is kept, and no id stands for two', () => {
    assert.deepEqual(
        DEFECTS.map((d) => d.id).sort(),
        [...KEPT].sort(),
        'update a defect whose code moved, and keep it; add a new one to KEPT',
    );
});

test('the text that a defect changes occurs once in its file, and each test named for it exists once', () => {
    const titles = listBrowserTests(root).map((t) => t.title);
    for (const defect of DEFECTS) {
        assert.equal(occurrences(defect), 1, `${defect.id} is stale: update its text in tests/defects/defects.mjs`);
        assert.ok(defect.caughtBy.length, `${defect.id} names no test`);
        for (const title of defect.caughtBy)
            assert.equal(titles.filter((t) => t === title).length, 1, `${defect.id} names “${title}”`);
    }
});

// ---- The runner, on a made-up application

const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'defects-'));
after(() => fs.rmSync(copy, { recursive: true, force: true }));
for (const name of ['build', 'tests', 'package.json', 'playwright.config.mjs'])
    fs.cpSync(path.join(root, name), path.join(copy, name), {
        recursive: true,
        filter: (from) => !/\.(?:spec|test)\.mjs$/.test(from),
    });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
const write = (name, text) => fs.writeFileSync(path.join(copy, name), text);

fs.mkdirSync(path.join(copy, 'src'));
write('src/app.js', 'door bell clock lamp garden gate stone paint brick brick\n');
// these stand in for the two stages of the build, and what the second one puts into the site is all that the tests see
write(
    'build/libraries.mjs',
    `import fs from 'node:fs';
fs.appendFileSync('made', 'once ');
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync('out/library', 'hinge lock');
`,
);
write(
    'build/site.mjs',
    `import fs from 'node:fs';
if (!fs.readFileSync('src/app.js', 'utf8').includes('stone')) throw new Error('nothing to build with');
fs.writeFileSync('out/record', 'of this copy');
fs.mkdirSync('dist');
fs.writeFileSync('dist/app.js', fs.readFileSync('src/app.js', 'utf8') + fs.readFileSync('out/library', 'utf8'));
`,
);
write(
    'tests/quarantine.json',
    JSON.stringify([{ file: 'tests/scenarios/house.spec.mjs', title: 'the gate creaks', issue: 1 }]),
);
write(
    'tests/scenarios/house.spec.mjs',
    `import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { skippedBrowserTest } from '../quarantine.mjs';
const has = (part) => fs.readFileSync(process.env.PLUMBLINE_ROOT + '/app.js', 'utf8').includes(part);
test('the door opens', () => { expect(has('door')).toBe(true); });
test('a guest comes in', () => { expect(has('door')).toBe(true); });
test('the bell rings', () => { if (!has('bell')) throw new Error('no bell to press'); });
test('the clock strikes', async () => {
    test.setTimeout(500);
    if (!has('clock')) await new Promise(() => {});
});
test('the lamp shines', () => { expect(has('lamp')).toBe(true); });
test('a guest reads', async () => {
    test.setTimeout(500);
    if (!has('lamp')) await new Promise(() => {});
});
test('the garden is green', () => { expect(has('garden')).toBe(true); });
test('a guest walks in the garden', async () => { if (!has('garden')) await new Promise(() => {}); });
test('the gate creaks', () => {
    const { file, title } = test.info();
    test.skip(!!skippedBrowserTest(path.join(import.meta.dirname, '../..'), file, title)); // as the fixture in app.mjs
    expect(has('gate')).toBe(true);
});
test('the sun shines', () => { expect(process.env.WEATHER ?? 'fine').toBe('fine'); });
test('twins', () => { expect(has('door')).toBe(true); });
test.describe('again', () => { test('twins', () => { expect(has('door')).toBe(true); }); });
`,
);
const defect = (id, find, ...caughtBy) => ({ id, title: `no ${id}`, file: 'src/app.js', find, replace: '', caughtBy });
write(
    'tests/defects/defects.mjs',
    `export const DEFECTS = ${JSON.stringify([
        defect('door', 'door', 'the door opens'),
        defect('gone', 'window', 'the door opens'),
        defect('two-places', 'brick', 'the door opens'),
        { ...defect('no-file', 'door', 'the door opens'), file: 'moved.js' },
        defect('stale-too', 'chimney', 'the door opens'),
        defect('unseen', 'paint', 'the door opens'),
        defect('renamed', 'door', 'the door opens', 'the gate opens'),
        defect('twins', 'door', 'twins'),
        defect('on-the-way', 'bell', 'the bell rings'),
        defect('hang', 'clock', 'the clock strikes'),
        defect('dark', 'lamp', 'the lamp shines'),
        defect('endless', 'garden', 'the garden is green'),
        defect('in-quarantine', 'gate', 'the gate creaks'),
        defect('not-built', 'stone', 'the door opens'),
    ])};`,
);

/** Runs the runner there. Answers its exit code, what it printed, and the outputs it gave to the nightly run. */
function run(...args) {
    return runIn({}, ...args);
}
function runIn(more, ...args) {
    const { NODE_TEST_CONTEXT, ...env } = process.env,
        outputs = path.join(copy, 'outputs');
    for (const left of [outputs, path.join(copy, 'made')]) fs.rmSync(left, { force: true });
    const { status, stdout, stderr } = spawnSync(process.execPath, ['tests/defects/run.mjs', ...args], {
        cwd: copy,
        encoding: 'utf8',
        env: { ...env, GITHUB_OUTPUT: outputs, ...more },
    });
    return {
        status,
        out: stdout + stderr,
        outputs: fs.existsSync(outputs) ? fs.readFileSync(outputs, 'utf8') : '',
    };
}

test('a defect that fails the test named for it is caught', () => {
    const { status, out } = run('door');
    assert.equal(status, 0, out);
    assert.match(out, /^caught {2}door: no door/m);
    assert.match(out, /^1 of 1 seeded defects are caught/m);
});

test('a stale defect, one that no test notices, and one whose test is gone or breaks down on the way fail the job', () => {
    const { status, out } = run();
    assert.equal(status, 1, out);
    for (const line of [
        'gone: no gone\n        stale: its text occurs 0 times in src/app.js',
        'two-places: no two-places\n        stale: its text occurs 2 times in src/app.js',
        'no-file: no no-file\n        stale: its text occurs 0 times in moved.js',
        'unseen: no unseen\n        these tests did not fail as they should: “the door opens” (passed)',
        'renamed: no renamed\n        these tests did not fail as they should: “the gate opens” (not found)',
        'twins: no twins\n        these tests did not fail as they should: “twins” (2 tests have this title)',
        'on-the-way: no on-the-way\n        these tests did not fail as they should: “the bell rings” (Error: no bell to press)',
        'not-built: no not-built\n        this copy could not be built: Command failed: ',
        'hang: no hang\n        these tests did not fail as they should: “the clock strikes” (Test timeout of 500ms exceeded.)',
    ])
        assert.ok(out.includes(`FAILED  ${line}`), `${line}\n\nwas not said in:\n${out}`);
    assert.match(out, /Error: nothing to build with/);
    assert.match(out, /^caught {2}in-quarantine: /m);
    assert.match(out, /^4 of 14 seeded defects are caught/m);
    assert.equal(fs.readFileSync(path.join(copy, 'made'), 'utf8'), 'once ', 'the libraries, for all copies');
    assert.deepEqual(fs.readdirSync(path.join(copy, 'out')), ['library'], 'and no copy wrote beside them');
});

test('the nightly run plays every test on each copy, says which others notice the defect, and names one that hangs', () => {
    const { status, out, outputs } = run('--whole', 'unbroken', 'door', 'dark', 'unseen');
    assert.equal(status, 1, out);
    assert.match(out, /^passed {2}unbroken: /m);
    assert.match(out, /^caught {2}door: .*\n +also noticed by 3: “a guest comes in”; “twins”; “twins”$/m);
    assert.match(out, /^FAILED {2}dark: .*\n +these tests hung until their time was over: “a guest reads”/m);
    assert.match(out, /^2 of 4 copies are as they should be/m);
    const reports = [...outputs.matchAll(/^report_1=(.*)$/gm)].map(([, report]) => JSON.parse(report));
    assert.deepEqual(
        reports.slice(0, -1).map((report) => report.split('\n')[0]),
        ['unbroken, door, unseen, dark', 'door, unseen, dark', 'unseen, dark', 'dark'].map(
            (left) => `stopped before these were tested: ${left}`,
        ),
        'a job that is stopped has told how far it came',
    );
    assert.match(reports[3], /\nunseen: no unseen\n/);
    assert.match(
        reports.at(-1),
        /^unseen: no unseen\n +these tests did not fail as they should: “the door opens” \(passed\)\ndark: no dark\n +these tests hung .*$/,
    );
});

test('a copy whose tests were stopped by the time limit is not called caught', () => {
    const { status, out } = run('--whole', '--minutes', '0.1', 'endless');
    assert.equal(status, 1, out);
    assert.match(out, /^FAILED {2}endless: /m);
    assert.match(out, /Timed out waiting 6s for/);
});

test('each machine of the nightly run takes its part, and together they take every copy once', () => {
    const taken = ['1/3', '2/3', '3/3'].map((part) => {
        const { out, outputs } = run('--whole', '--part', part, 'gone', 'two-places', 'no-file', 'stale-too');
        assert.match(outputs, new RegExp(`^(report_${part[0]}=".*"\\n)+$`));
        return [...out.matchAll(/^(?:passed|caught|FAILED) {2}([\w-]+):/gm)].map(([, id]) => id);
    });
    assert.deepEqual(taken, [['gone', 'stale-too'], ['two-places'], ['no-file']]);
});

test('a test that fails without any defect is told of, because it proves nothing about the others', () => {
    const { status, out } = runIn({ WEATHER: 'rain' }, '--whole', 'unbroken');
    assert.equal(status, 1, out);
    assert.match(
        out,
        /^FAILED {2}unbroken: .*\n +these tests fail without a defect: “the sun shines” \(Error: expect/m,
    );
});

test('a name that is no defect is refused, and so is a part that does not exist', () => {
    for (const args of [['nothing'], ['--part', '3/2'], ['--part', '0/2'], ['--part', 'two']])
        assert.equal(run(...args).status, 1, args.join(' '));
});
