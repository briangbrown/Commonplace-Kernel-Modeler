// The coverage report (D005): it joins what the Node tests and the browser tests ran, by file, and it blocks nothing.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { Session } from 'node:inspector/promises';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Coverage, noteNodeTests, partsIn, report, sources } from '../build/coverage.mjs';
import { CUT, createCore, placesHeld } from './core/seam.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-coverage-')),
    at = (...names) => path.join(root, ...names);
after(() => fs.rmSync(root, { recursive: true, force: true }));
const write = (name, text) => {
    fs.mkdirSync(path.dirname(at(name)), { recursive: true });
    fs.writeFileSync(at(name), text);
};

/** Runs a file in Node, and answers what V8 counted in the scripts of its folder. */
function scripts(file, folder) {
    execFileSync(process.execPath, ['--no-warnings', at(file)], {
        env: { PATH: process.env.PATH, NODE_V8_COVERAGE: at(folder) },
    });
    const written = fs.readdirSync(at(folder)).map((name) => JSON.parse(fs.readFileSync(at(folder, name), 'utf8')));
    return written.flatMap(({ result }) => result).filter(({ url }) => url.includes(path.basename(root)));
}
/** The rows of a report, each as its cells. */
const rows = (text) => [...text.matchAll(/^\| (?!File|---)(.*) \|$/gm)].map(([, cells]) => cells.split(' | '));
const never = (text) => [...text.matchAll(/^- (.*)$/gm)].map(([, line]) => line);

test('a built script is reported as its sources, together with the tests that read the sources', async () => {
    write(
        'src/core/area.ts',
        `import { half } from './half.ts';
interface Size { x: number; y: number }

export const area = (s: Size): number => s.x * s.y;
/** A comment is no code. */
export function triangle(s: Size): number {
    return half(area(s));
}
export function kind(s: Size): string {
    if (s.x === s.y) return 'square';
    return 'rectangle';
}
`,
    );
    write('src/core/half.ts', 'export const half = (x: number) => x / 2;\n');
    write('src/core/never-loaded.ts', 'export const nobody = 1;\n');
    write(
        'src/page.ts',
        "import { area, kind, triangle } from './core/area.ts';\nkind({ x: area({ x: 1, y: 2 }), y: 2 });\nif (!globalThis.process) triangle({ x: 1, y: 1 });\n"
            + "const greet = (name: string) => name + name;\nif (!globalThis.process) greet(greet('you'));\n",
    );
    write('node-test.ts', "import { triangle } from './src/core/area.ts';\ntriangle({ x: 1, y: 1 });\n");
    await build({
        absWorkingDir: root,
        entryPoints: { app: 'src/page.ts' },
        outdir: 'dist',
        bundle: true,
        minify: true,
        format: 'esm',
        sourcemap: 'linked',
    });

    const page = new Coverage('browser', root),
        node = new Coverage('node', root);
    for (const script of scripts('dist/app.js', 'ran-in-page'))
        page.addServed({ ...script, url: 'http://127.0.0.1:1/app.js' }, at('dist'));
    for (const script of scripts('node-test.ts', 'ran-in-node')) {
        const file = script.url.split(`${path.basename(root)}/`)[1];
        if (file.startsWith('src/')) node.add(script, file, fs.readFileSync(at(file), 'utf8'));
    }
    page.write(at('noted/one'));
    node.write(at('noted/two'));

    const text = report(partsIn(at('noted')), sources(root));
    assert.deepEqual(rows(text), [
        ['src/core/area.ts', '8', '87 %', '62 %', '62 %', '3', '0'],
        ['src/core/half.ts', '1', '100 %', '100 %', '0 %', '1', '0'],
        ['src/core/never-loaded.ts', '1', '0 %', '0 %', '0 %', '0', '0'],
        ['src/page.ts', '5', '40 %', '0 %', '40 %', '1', '1'],
        ['**All**', '15', '66 %', '40 %', '46 %', '5', '1'],
    ]);
    // the built script calls it by another name
    assert.deepEqual(never(text), ['src/page.ts:4 `greet`']);
});

test('app.js is reported by its sections, and a file that changed since is no report', () => {
    const line = (n, title) => `/* ───── ${n}. ${title} ───── */`,
        app = [
            line(1, 'Small helpers'),
            'const two = () => 2;',
            line(2, 'Units'),
            'const never = () => 3;',
            '// no code',
            'two();',
        ].join('\n');
    const noted = new Coverage('browser'),
        from = app.indexOf('() => 3'),
        whole = { startOffset: 0, endOffset: app.length, count: 1 };
    noted.add(
        {
            url: '',
            functions: [
                { functionName: '', ranges: [whole] },
                {
                    functionName: 'two',
                    ranges: [{ startOffset: app.indexOf('() => 2'), endOffset: app.indexOf('2;') + 1, count: 1 }],
                },
                { functionName: 'never', ranges: [{ startOffset: from, endOffset: from + 7, count: 0 }] },
            ],
        },
        'src/app.js',
        app,
    );
    noted.write(at('sections'));
    const text = report(partsIn(at('sections')), { 'src/app.js': app });
    assert.deepEqual(rows(text), [
        ['src/app.js, 1. Small helpers', '1', '100 %', '0 %', '100 %', '1', '0'],
        ['src/app.js, 2. Units', '2', '50 %', '0 %', '50 %', '1', '1'],
        ['**All**', '3', '66 %', '0 %', '66 %', '2', '1'],
    ]);
    assert.deepEqual(never(text), ['src/app.js:4 `never`']);
    assert.throws(
        () => report(partsIn(at('sections')), { 'src/app.js': `${app}\n` }),
        /src\/app\.js is not the file that/,
    );
});

test('what the seam runs is found at its place in app.js, and a changed copy is left out', async () => {
    const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'),
        held = placesHeld(app);
    assert.equal(held.length, app.length);
    for (const [text, kept] of /** @type {[string, number][]} */ ([
        ['async function buildSample(', 1],
        ['const AUTOSAVE_KEY =', 0],
    ]))
        assert.equal(held[app.indexOf(text)], kept, text);

    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
    await createCore();
    await createCore({ source: `// changed\n${app}` });
    const { result } = await session.post('Profiler.takePreciseCoverage');
    session.disconnect();
    const [own, changed] = ['app.js', 'app.js?changed'].map((end) => result.filter(({ url }) => url.endsWith(end)));
    assert.deepEqual([own.length, changed.length], [1, 1]);
    for (const name of ['parseLength', 'buildSample']) {
        const { startOffset, endOffset } = own[0].functions.find((f) => f.functionName === name).ranges[0];
        assert.match(app.slice(startOffset, endOffset), new RegExp(`^(async )?function ${name}\\([^]*\\}$`));
    }
});

test('a section that the seam leaves out did not run in Node, whatever the file is called', () => {
    const seam = new URL('./core/seam.mjs', import.meta.url).href;
    write('uses-the-core.mjs', `import { createCore } from '${seam}';\nawait createCore();\n`);
    scripts('uses-the-core.mjs', 'ran-in-core');
    noteNodeTests(at('ran-in-core'), at('noted-core'), { CUT, placesHeld });
    const found = rows(report(partsIn(at('noted-core')), sources())),
        file = path.relative(path.join(import.meta.dirname, '..'), fileURLToPath(CUT)),
        inNode = (section) => found.find(([name]) => name.startsWith(`${file}, ${section}. `))[3];
    for (const section of [6, 7, 8, 9, 10, 11, 12, 14]) assert.equal(inNode(section), '0 %', `section ${section}`);
    for (const section of [1, 2, 3, 4, 5]) assert.match(inNode(section), /^[1-9]\d* %$/, `section ${section}`);
});

test('notes that fail are told, and fail no test', () => {
    const repository = path.join(import.meta.dirname, '..');
    for (const name of ['build', 'tests', 'package.json', 'playwright.config.mjs'])
        fs.cpSync(path.join(repository, name), at('copy', name), {
            recursive: true,
            filter: (from) => !/\.(?:spec|test)\.mjs$|\.png$/.test(from),
        });
    for (const name of ['node_modules', 'src'])
        fs.symlinkSync(path.join(repository, name), at('copy', name), 'junction');
    write('copy/tests/quarantine.json', '[]');
    // as a process leaves it that is ended while it writes
    write(
        'copy/tests/plain.test.mjs',
        `import fs from 'node:fs';
import test from 'node:test';
test('steady', () => fs.writeFileSync(process.env.NODE_V8_COVERAGE + '/cut-off.json', '{"result":[{"url":"fi'));
`,
    );
    // opens no page, because the job that runs the Node tests has no browser
    write(
        'copy/tests/scenarios/plain.spec.mjs',
        `import { test as full } from './app.mjs';
const test = full.extend({ violations: [async ({}, use) => use([]), { auto: true }] });
test('steady', ({ coverage }) => { coverage.add({ url: '', functions: [] }, 'src/app.js', ''); });
`,
    );
    const { NODE_TEST_CONTEXT, NODE_V8_COVERAGE, ...env } = process.env;
    const told = (noted, ...args) => {
        const { status, stdout, stderr } = spawnSync(process.execPath, args, {
            cwd: at('copy'),
            encoding: 'utf8',
            env: { ...env, PLUMBLINE_COVERAGE: noted, PLUMBLINE_ROOT: at('copy') },
        });
        assert.equal(status, 0, stdout + stderr);
        return /^A step of the coverage notes failed, .*$/m.exec(stdout)?.[0] ?? stdout;
    };
    assert.match(told(at('noted-copy'), 'tests/run-node.mjs'), /JSON/);
    const browserTests = ['node_modules/@playwright/test/cli.js', 'test', '--project=full'];
    assert.match(told(at('copy/package.json'), ...browserTests), /EEXIST|ENOTDIR/); // no folder can be made there
});
