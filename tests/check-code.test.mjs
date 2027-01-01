// The check of the code, tested with faults put into a copy of it (D005): a check that no longer covers a folder,
// a kind of file or one of the three tools fails here.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, afterEach } from 'node:test';
import { checkStyle, checkTypes, functionName } from '../build/check-code.mjs';
import { checkQuarantine } from './quarantine.mjs';

const root = path.join(import.meta.dirname, '..');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'check-code-'));
after(() => fs.rmSync(copy, { recursive: true, force: true }));
const SKIP = ['.git', 'dist', 'docs', 'node_modules', 'out', 'test-results'];
for (const name of fs.readdirSync(root)) {
    if (!SKIP.includes(name)) fs.cpSync(path.join(root, name), path.join(copy, name), { recursive: true });
}
const code = fs
    .readdirSync(copy, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(?:[mc]?[jt]s|css|html)$/.test(f));
fs.symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');

/** Puts a file into the copy until the test ends: a new one, or one that is there, changed by `edit`. */
function put(name, edit) {
    const file = path.join(copy, name),
        before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    const now = typeof edit === 'string' ? edit : edit(before);
    assert.notEqual(now, before, `the fault changes nothing in ${name}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, now);
    undo.push(() => (before === null ? fs.rmSync(file) : fs.writeFileSync(file, before)));
}
const undo = [];
afterEach(() => {
    for (const step of undo.splice(0)) step();
});

/** What `npm run check:code` answers in the copy. */
function command() {
    const { GITHUB_ACTIONS, ...env } = process.env;
    const { status, stdout } = spawnSync(process.execPath, [path.join(copy, 'build/check-code.mjs')], {
        env,
        encoding: 'utf8',
    });
    return {
        status,
        errors: stdout
            .split('\n')
            .filter((l) => l.startsWith('error: '))
            .map((l) => l.slice(7)),
    };
}

test('the code passes', () => {
    assert.deepEqual(command(), { status: 0, errors: [] });
});

// The three of D005-3, and those of TypeScript (D002). The kernel call is written as if an upgrade had renamed the function.
/** @type {[string, string, string | ((code: string) => string), ...RegExp[]][]} */
const FAULTS = [
    ['a lint error', 'tests/fault.mjs', 'const unused = 1;\n', /:1: lint\/correctness\/noUnusedVariables: /],
    [
        'a new file that is not formatted',
        'build/fault.mjs',
        'export const list = [1,2];\n',
        /:1: not formatted: run `npm run format`$/,
    ],
    [
        'a type error',
        'src/app.js',
        (code) => code.replace('K.sweep(', 'K.sweepAlong('),
        /:\d+: TS\d+: Property 'sweepAlong' does not exist/,
    ],
    [
        'a wrong name of three.js',
        'src/app.js',
        (code) => code.replace('new THREE.BufferGeometry(', 'new THREE.BufferGeometri('),
        /:\d+: TS\d+: Property 'BufferGeometri' does not exist/,
    ],
    [
        'an enum, which is no type but code',
        'src/base/fault.ts',
        "export enum Axis {\n    X = 'x',\n}\n",
        /:1: TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled/,
        /:1: layers: only declares: this runs when the module is imported: export enum Axis {$/,
    ],
    [
        'a namespace with code in it',
        'src/base/fault.ts',
        'namespace Axis {\n    export const X = 1;\n}\nexport const axis = Axis.X;\n',
        /:1: TS1294: /,
        /:1: layers: only declares: /,
    ],
    [
        'a parameter that makes a property',
        'src/base/fault.ts',
        'export class Axis {\n    constructor(readonly name: string) {}\n}\n',
        /:2: TS1294: /,
    ],
    [
        'a type that is exported like a value, which Node would look for',
        'src/client/view/fault.ts',
        "export { Object3DEventMap } from 'three';\n",
        /:1: TS1205: Re-exporting a type/,
    ],
    // tests/structure.test.mjs has every rule of the layers
    [
        'an import that the layer may not make',
        'src/core/formats/fault.js',
        "export * from 'three';\n",
        /:1: layers: package three: core\.formats may not import the package three$/,
    ],
    [
        'an entry of the baseline that is no longer true',
        'src/layers.json',
        (list) => list.replace('"rule": "imports app"', '"rule": "imports client.view"'),
        /:1: layers: the baseline entry "src\/hosts\/browser\/boot: imports client\.view" is stale/,
    ],
];
for (const [fault, name, edit, ...expected] of FAULTS) {
    test(`the command fails on ${fault}`, () => {
        put(name, edit);
        const { status, errors } = command();
        assert.equal(status, 1);
        // an error that the code has today fails 'the code passes', and no other test
        const here = errors.filter((e) => e.startsWith(`${name}:`));
        assert.equal(here.length, expected.length, errors.join('\n'));
        for (const [i, error] of expected.entries()) assert.match(here[i], error);
    });
}

// The results of D003 and D004 have this shape. Without `strict` the compiler does not see that `!r.ok` leaves the error.
test('a file of TypeScript in src/ is judged by the strict check alone', () => {
    put(
        'src/base/result.ts',
        `type Result<T> = { ok: true; value: T } | { ok: false; error: { code: string } };

export function unwrap<T>(r: Result<T>): T {
    if (!r.ok) throw new Error(r.error.code);
    return r.value;
}
export const codeOf = (r: Result<number>) => (r.ok ? '' : r.error.code);
`,
    );
    // app.js is judged by the loose check, which reads what it imports
    put('src/app.js', (code) => `import './base/result.ts';\n${code}`);
    assert.deepEqual(command(), { status: 0, errors: [] });
});

test('the command checks format, lint and types in every folder with scripts, and the page and its style', () => {
    const inFolders = [...new Set(code.filter((f) => f.endsWith('.mjs')).map(path.dirname))].map((folder) =>
        path.posix.join(folder, 'fault.mjs'),
    );
    assert.ok(
        ['build', 'tests/scenarios'].every((f) => inFolders.includes(`${f}/fault.mjs`)),
        inFolders.join(),
    );
    const fault = `/** @type {number} */
export const count = "one";
const unused = 1;
`;
    for (const name of inFolders) put(name, fault);
    // the first line is wrong only for a strict check
    const strictly = [...new Set(code.filter((f) => f.startsWith('src/')).map(path.dirname))].map((folder) =>
        path.posix.join(folder, 'fault.ts'),
    );
    assert.ok(strictly.includes('src/core/formats/fault.ts'), strictly.join());
    for (const name of strictly)
        put(name, 'export const count = (list?:string[]) => list.length;\nconst unused = 1;\n');
    put('index.html', (page) => page.replace('<html lang="en"', '<html'));
    put('404.css', (style) => style + 'p{color:red;color:blue}\n');

    const { errors } = command();
    const kinds = (name) =>
        errors
            .filter((e) => e.startsWith(`${name}:`))
            .map((e) => e.match(/not formatted|lint\/\w+\/\w+|TS\d+|layers: \w+/)?.[0])
            .sort();
    for (const name of inFolders)
        assert.deepEqual(kinds(name), ['TS2322', 'lint/correctness/noUnusedVariables', 'not formatted'], name);
    for (const name of strictly) {
        const layerless = path.dirname(name) === 'src' ? ['layers: layer'] : [];
        assert.deepEqual(
            kinds(name),
            ['TS18048', ...layerless, 'lint/correctness/noUnusedVariables', 'not formatted'],
            name,
        );
    }
    assert.deepEqual(kinds('index.html'), ['lint/a11y/useHtmlLang']);
    assert.deepEqual(kinds('404.css'), ['lint/suspicious/noDuplicateProperties', 'not formatted']);
});

// The review renamed `massProperties`, and nothing noticed (OPS-9). It is called on parts from many places.
test('a kernel query under a wrong name fails at every call', () => {
    let calls = 0;
    put('src/app.js', (code) =>
        code.replace(/\.massProperties\(/g, () => {
            calls++;
            return '.massProperty(';
        }),
    );
    const errors = checkTypes(copy).filter((e) => /'massProperty' does not exist/.test(e.message));
    assert.ok(calls > 1);
    assert.equal(errors.length, calls);
});

test('a comment that hides a finding fails, whatever it hides', () => {
    // put together here, because this file is checked too
    const forms = ['-ignore lint/complexity/noExcessiveCognitiveComplexity: x', '-ignore-all lint: x']
        .concat(['-ignore-start lint: x', '-ignore-end lint: x'])
        .map((form) => `biome${form}`)
        .concat(['-ignore', '-nocheck', '-expect-error'].map((form) => `@ts${form}`));
    put('tests/fault.mjs', forms.map((form) => `// ${form}\n`).join(''));
    put('index.html', (page) => page.replace('<body', `<!-- ${forms[0]} -->\n<body`));
    const { status, errors } = command();
    assert.equal(status, 1);
    const hiding = errors.filter((e) => / hides a finding: /.test(e));
    assert.equal(hiding.length, forms.length + 1, errors.join('\n'));
    assert.ok(hiding[0].startsWith('index.html:'), hiding[0]);
});

test('a fixed wait in a test fails, and a time limit does not', () => {
    put(
        'tests/fault.mjs',
        `import { test } from '@playwright/test';

test('waits', async ({ page }) => {
    test.setTimeout(90_000);
    await page.waitForTimeout(300);
    await new Promise((done) => setTimeout(done, 300));
});
`,
    );
    const lines = checkStyle(copy).filter(
        (e) => e.file === 'tests/fault.mjs' && /A test never waits a fixed time/.test(e.message),
    );
    assert.deepEqual(
        lines.map((e) => e.line),
        [5, 6],
    );
});

// The ways to make markup from a text that a browser offers, with a member of each family of names (D008).
const MARKUP = [
    'e.innerHTML = t',
    'e.outerHTML += t',
    "e['innerHTML'] = t",
    'e[`innerHTML`] = t',
    'Object.assign(e, { innerHTML: t })',
    "e?.insertAdjacentHTML('beforeend', t)",
    'e.setHTML(t)',
    'e.setHTMLUnsafe(t)',
    'Document.parseHTMLUnsafe(t)',
    'e.appendHTML(t)',
    'e.prependHTMLUnsafe(t)',
    'e.beforeHTML(t)',
    "e['afterHTMLUnsafe'](t)",
    'e.firstChild.replaceWithHTMLUnsafe(t)',
    'e.streamHTMLUnsafe().getWriter().write(t)',
    'e.streamAppendHTML()',
    "document.createElement('iframe').srcdoc = t",
    "e.setAttribute('srcdoc', t)",
    "e.setAttribute('SRCDOC', t)",
    'new Range().createContextualFragment(t)',
    'new DOMParser()',
    "document.execCommand('insertHTML', false, t)",
    "document.execCommand('inserthtml', false, t)",
    'document.writeln(t)',
    'document.write(t)',
    "window.document['write'](t)",
    'e.ownerDocument.write(t)',
];
/** And those that only TypeScript can write. */
const MARKUP_TS = [
    '(e as any).innerHTML = t',
    "(e['innerHTML'] as string) = t",
    '(document as any).write(t)',
    '(document as Document)["write"](t)',
    '(e.ownerDocument as Document | null)?.write(t)',
    'e.ownerDocument!.write(t)',
];
test('text that becomes markup fails in every file of the application', () => {
    const files = code.filter((f) => /^(?!tests\/|build\/).*\.(?:m?js|ts)$/.test(f));
    assert.ok(
        ['src/app.js', 'src/hosts/browser/boot.ts', 'src/core/formats/read.js'].every((f) => files.includes(f)),
        files.join(),
    );
    const callsIn = (file) => (file.endsWith('.ts') ? [...MARKUP, ...MARKUP_TS] : MARKUP);
    const first = new Map();
    for (const file of [...files, 'src/core/new.js', 'src/core/new.ts'])
        put(file, (before) => {
            const start = `${before ?? ''}\nconst e = document.body,\n    t = '';`;
            first.set(file, start.split('\n').length + 1);
            return (
                start
                + callsIn(file)
                    .map((call) => `\n${call};`)
                    .join('')
            );
        });
    const found = checkStyle(copy).filter((e) => /Text never becomes markup/.test(e.message));
    for (const [file, line] of first)
        assert.deepEqual(
            [...new Set(found.filter((e) => e.file === file).map((e) => callsIn(file)[e.line - line]))].sort(),
            [...callsIn(file)].sort(),
            file,
        );
});

// D005: the gate skips five tests at most, each with an issue, and never one that is gone.
test('a sixth test in quarantine fails', () => {
    const file = 'tests/scenarios/view.spec.mjs';
    const titles = [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/^test\(\s*'(.+?)',/gm)].map(
        (m) => m[1],
    );
    const entries = titles.slice(0, 6).map((title, i) => ({ file, title, issue: i + 1 }));
    assert.equal(entries.length, 6);
    put('tests/quarantine.json', JSON.stringify(entries, null, 2));
    const found = checkQuarantine(copy).map((e) => e.message);
    assert.deepEqual(found, ['quarantine: it has 6 entries, and 5 are allowed: repair one of these tests']);
    const { status, errors } = command();
    assert.equal(status, 1);
    assert.ok(errors.includes(`tests/quarantine.json:1: ${found[0]}`), errors.join('\n'));

    put('tests/quarantine.json', JSON.stringify(entries.slice(1), null, 2));
    assert.deepEqual(checkQuarantine(copy), []);
});

test('an entry in quarantine needs an issue and a test that exists', () => {
    const file = 'tests/serve.test.mjs',
        browser = 'tests/scenarios/view.spec.mjs';
    const [, title] = fs.readFileSync(path.join(root, file), 'utf8').match(/^test\('(.+?)',/m);
    /** @type {[any, string][]} */
    const faults = [
        [{ file, title }, 'it has no issue: give the number of an issue on GitHub'],
        [{ file, title, issue: '12' }, 'it has no issue: give the number of an issue on GitHub'],
        [{ file, title: `${title} too`, issue: 12 }, `${file} has no test with this title`],
        [{ file: browser, title, issue: 12 }, `${browser} has no test with this title`],
        [{ file: 'tests/gone.spec.mjs', title, issue: 12 }, 'tests/gone.spec.mjs has no test with this title'],
    ];
    put('tests/quarantine.json', JSON.stringify([...faults.map(([entry]) => entry)], null, 2));
    assert.deepEqual(
        checkQuarantine(copy).map((e) => e.message),
        faults.map(([{ title: of }, words]) => `quarantine: "${of}": ${words}`),
    );
    put('tests/quarantine.json', JSON.stringify([{ file, title, issue: 12 }], null, 2));
    assert.deepEqual(checkQuarantine(copy), []);
});

test('the list of functions over the limit has to be exact', () => {
    put('build/complexity.json', (list) => list.replace('"infer"', '"vec"'));
    const found = checkStyle(copy);
    const unlisted = found.filter(
        (e) => e.file === 'src/app.js' && /noExcessiveCognitiveComplexity: infer: /.test(e.message),
    );
    assert.equal(unlisted.length, 1);
    const stale = found.filter((e) => e.file === 'build/complexity.json').map((e) => e.message);
    assert.deepEqual(stale, ['src/app.js: vec is not over the limit, or is gone: take it off the list']);
});

// An entry moves with its function (D002, "Conventions"), so its file can be new. The number can only go down: lower it
// with every function that is split.
test('the list of functions over the limit does not grow', () => {
    const list = JSON.parse(fs.readFileSync(path.join(root, 'build/complexity.json'), 'utf8'));
    assert.equal(Object.values(list).flat().length, 25);
});

test('a function in that list is named by the code around it', () => {
    const lines = `
const ops = {
    push(face) {
        if (face) {
            return transact('Push/Pull', async (tx) => {
            });
        }
    },
};
export async function load(
    file,
) {
    try {
    } catch (e) {
        const retry = () => {};
    }
}
window.addEventListener('keydown', (e) => {
class Tx {
    static of(steps) {
const wrapped = {
    push(face) {
        return transact(
            'Push/Pull',
            async (tx) => {
            },
            { replaceLast },
        );
    },
};
canvas.addEventListener(
    'wheel',
    function (e) {`.split('\n');
    const name = (text) => functionName(lines, lines.findIndex((l) => l.includes(text)) + 1);
    const starts = ['transact(', 'push(', ') {', 'retry', 'keydown', 'static', '    async (tx)', 'function (e)'];
    assert.deepEqual(starts.map(name), [
        'ops > push > transact',
        'ops > push',
        'ops > push',
        'load > retry',
        'window.addEventListener keydown',
        'Tx > of',
        // however the call is wrapped
        'wrapped > push > transact',
        'canvas.addEventListener wheel',
    ]);
});
