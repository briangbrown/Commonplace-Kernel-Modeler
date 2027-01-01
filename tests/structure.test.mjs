// The check of the layers (D002), tested on a small made-up tree that keeps every rule: each violation is one file added
// to it. The violations are text here, so neither the linter nor the check itself takes them for sources.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { checkStructure } from '../build/check-structure.mjs';

const root = path.join(import.meta.dirname, '..');
const list = JSON.parse(fs.readFileSync(path.join(root, 'src/layers.json'), 'utf8'));
const copies = fs.mkdtempSync(path.join(os.tmpdir(), 'structure-'));
after(() => fs.rmSync(copies, { recursive: true, force: true }));

const CLEAN = {
    'src/app.js':
        "import { read } from './core/formats/inner.ts';\nimport * as THREE from 'three';\nlet n = 0;\ndocument.title = String(read + n++);\nexport const s = new THREE.Scene();\n",
    'src/packages.ts': "export * as THREE from 'three';\n",
    'src/base/index.ts':
        "export { z } from './schema/library.ts';\nexport * from './store.ts';\nexport type { Host } from './host.ts';\n",
    'src/base/schema/library.ts': "import { z } from 'zod';\n\nz.config({ jitless: true });\nexport { z };\n",
    'src/base/store.ts': 'export const createStore = <T>(value: T) => ({ get: () => value });\n',
    'src/base/host.ts':
        'export interface Host { clock: { now(): number }; since: Date; of: Partial<Record<string, URL>> }\n',
    'src/core/kernel/index.ts':
        "import { Model } from '@commonplace-technologies/kernel';\nimport { lerp } from '@commonplace-technologies/kernel/math';\nexport const create = () => new Model(lerp);\n",
    'src/core/document/index.ts':
        "import { createStore } from '../../base/index.ts';\nimport { create } from '../kernel/index.ts';\nexport const settings = { n: 0 };\nexport const createDocument = () => createStore(create());\n",
    'src/core/document/inner.ts': 'export const inner = 1;\n',
    'src/core/formats/inner.ts': 'export const read = 1;\n',
    // what looks like a violation, and is none
    'src/core/commands/index.ts': `import { type Host, z } from '../../base/index.ts';
import type { ops as Ops } from './ops.ts';
export const SIZES = new Map(Object.entries({ a: Math.sqrt(2) }));
export const UNITS = ['mm', 'm'] as const;
const Name = z.string().refine((v) => v !== String(Date.parse(v)));
const Short = Name.max(3);
export const shape = z.strictObject({ name: Name.optional() }).extend({ short: Short.nullable() });
const { max, PI: half = 2 } = Math;
const TABLE = Object.freeze({ list: [1, 2] });
export class Counter {
    static LIMIT = 42;
    n = Number(new Date(0));
    up() { this.n++; }
    static from(n: number) { return { n, up() { this.n++; }, set to(v: number) { this.n = v; } }; }
}
export function use(host: Host, document: string, n = 0) {
    const copy = new Map(SIZES), own = { document, n: [max(half, 1)] };
    copy.set('b', 2);
    own.n.push(...TABLE.list);
    own.document = typeof structuredClone + new Blob([document]).size;
    for (const window of own.n) if (window > Date.UTC(1970)) own.n.length = 0;
    return { copy, now: host.clock.now(), name: own, dated: host instanceof Date, clear: (x: typeof Ops) => x.delete(1) };
}
`,
    'src/core/commands/ops.ts':
        "import { use } from './index.ts';\nexport const ops = { delete: (n: number) => n, push: (n: number): unknown => [ops.delete(n), use] };\n",
    'src/core/api/index.ts':
        "import { createDocument } from '../document/index.ts';\nexport const createCore = () => createDocument();\n",
    'src/client/session/index.ts':
        "import { createCore } from '../../core/api/index.ts';\nexport const session = () => createCore();\n",
    'src/client/view/index.ts':
        "import { LineMaterial } from 'three/addons/lines/LineMaterial.js';\nexport const line = () => new LineMaterial({ width: window.devicePixelRatio });\n",
    'src/hosts/browser/index.ts':
        "import { session } from '../../client/session/index.ts';\nexport const start = () => { document.title = String(session()); };\n",
    'src/hosts/browser/boot.js': "const { start } = await import('./index.ts');\nstart();\n",
    'src/hosts/browser/runner-worker.js': "postMessage('ready');\n",
    'src/hosts/node/index.ts': "import fs from 'node:fs';\nexport const start = () => fs.readdirSync(process.cwd());\n",
};

/** What the check says about the clean tree with these files added. */
let trees = 0;
function check(added = {}, baseline = [], layers = list.layers) {
    const tree = path.join(copies, String(trees++));
    const files = { ...CLEAN, ...added, 'src/layers.json': JSON.stringify({ layers, baseline }) };
    for (const [file, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
        fs.writeFileSync(path.join(tree, file), text);
    }
    return checkStructure(tree).map(({ file, line, message }) => `${file}:${line}: ${message}`);
}

test('the sources keep the rules, but for what the baseline holds', () => {
    assert.deepEqual(checkStructure(root), []);
});

test('only the two scripts that wait for D002-10 are free of the rules', () => {
    assert.deepEqual(
        list.layers.filter((l) => l.free).map((l) => [l.path, l.free]),
        [
            ['src/app', 'D002-10'],
            ['src/packages', 'D002-10'],
        ],
    );
});

test('a tree that keeps the rules passes', () => {
    assert.deepEqual(check(), []);
});

const COMMAND = 'src/core/commands/a.ts',
    SESSION = 'src/client/session/a.ts',
    BASE = 'src/base/a.ts',
    OTHER_ENDING = 'export const a = () => document.title;\n';
/** @type {Record<string, [file: string, text: string, rule: string]>} */
const VIOLATIONS = {
    // imports
    'a lower layer imports a higher one': [
        BASE,
        "import { inner } from '../core/document/index.ts';\nexport const a = inner;\n",
        'imports core.document',
    ],
    'the same, for a type only': [
        BASE,
        "import type { createCore } from '../core/api/index.ts';\nexport type A = typeof createCore;\n",
        'imports core.api',
    ],
    'the same, by import() in a type': [
        BASE,
        "export type A = typeof import('../core/api/index.ts');\n",
        'imports core.api',
    ],
    'the same, by export from': [BASE, "export { createCore } from '../core/api/index.ts';\n", 'imports core.api'],
    'the same, on demand': [BASE, "export const a = () => import('../core/api/index.ts');\n", 'imports core.api'],
    'an import whose name is computed': [BASE, 'export const a = (n: string) => import(n);\n', 'import'],
    'the same, in the module that is not moved yet': ['src/app.js', 'export const a = (n) => import(n);\n', 'import'],
    'an import that cannot be erased': [BASE, "import a = require('./store.ts');\nexport { a };\n", 'import'],
    'the client imports a layer of the core below the API': [
        SESSION,
        "import { createDocument } from '../../core/document/index.ts';\nexport const a = createDocument;\n",
        'imports core.document',
    ],
    'an import past the index': [
        COMMAND,
        "import { inner } from '../document/inner.ts';\nexport const a = inner;\n",
        'past the index',
    ],
    'an import of a folder': [
        COMMAND,
        "import { inner } from '../document';\nexport const a = inner;\n",
        'past the index',
    ],
    'a package that the layer may not use': [
        'src/core/document/a.ts',
        "import { Vector3 } from 'three';\nexport const a = () => new Vector3();\n",
        'package three',
    ],
    'a part of a package': [
        'src/core/document/a.ts',
        "import { LineMaterial } from 'three/addons/lines/LineMaterial.js';\nexport const a = () => new LineMaterial();\n",
        'package three',
    ],
    'a package by its path': [
        'src/core/document/a.ts',
        "export * as a from '../../../node_modules/three/build/three.module.js';\n",
        'import',
    ],
    'a package whose name begins like an allowed one': [BASE, "export * from 'zod-extras';\n", 'package zod-extras'],
    'the kernel outside its adapter': [
        COMMAND,
        "import { Model } from '@commonplace-technologies/kernel';\nexport const a = () => new Model();\n",
        'package @commonplace-technologies/kernel',
    ],
    'a built-in module of Node in the core': [
        COMMAND,
        "import fs from 'node:fs';\nexport const a = fs;\n",
        'package node:fs',
    ],
    'the page that Node has no part of': [
        'src/hosts/node/a.ts',
        "import { a } from '../../client/view/index.ts';\nexport { a };\n",
        'imports client.view',
    ],
    'an import of what the browser starts': [
        'src/hosts/browser/a.ts',
        "import './boot.js';\nexport const a = 1;\n",
        'starts by itself',
    ],
    'an import by a reference comment': [
        BASE,
        '/// <reference path="../core/api/index.ts" />\nexport const a = 1;\n',
        'import',
    ],
    'the names of the page, brought in by a reference comment': [
        COMMAND,
        '/// <reference lib="dom" />\nexport const a = () => document.title;\n',
        'import',
    ],
    'the types of Node, brought in by a reference comment': [
        BASE,
        '/// <reference types="node" />\nexport const a = 1;\n',
        'import',
    ],
    'the same, in the module that is not moved yet, where it would hide what others use': [
        'src/app.js',
        '/// <reference lib="dom" />\nexport const a = 1;\n',
        'import',
    ],
    'a file in no layer': ['src/other/a.ts', 'export const a = 1;\n', 'layer'],
    'a file beside the folder of its layer': ['src/base.ts', 'export const a = 1;\n', 'layer'],
    'a file in a folder named like a module that is not moved yet': ['src/app/a.ts', 'export const a = 1;\n', 'layer'],
    'a file that loads itself through another': [
        'src/base/store.ts',
        "import { a } from './index.ts';\nexport const createStore = <T>(value: T) => ({ get: () => value, a });\n",
        'circle',
    ],
    // another ending
    'a .tsx file': ['src/core/commands/a.tsx', OTHER_ENDING, 'ending'],
    'a .jsx file': ['src/core/commands/a.jsx', OTHER_ENDING, 'ending'],
    'a .mts file': ['src/core/commands/a.mts', OTHER_ENDING, 'ending'],
    'a .cts file': ['src/core/commands/a.cts', OTHER_ENDING, 'ending'],
    'a .mjs file': ['src/core/commands/a.mjs', OTHER_ENDING, 'ending'],
    'a .cjs file': ['src/core/commands/a.cjs', OTHER_ENDING, 'ending'],
    // what only a page, Node or the host has
    'the page in the core': [COMMAND, "export const a = () => document.querySelector('x');\n", 'runs anywhere'],
    'the page, where another function has a local of that name': [
        COMMAND,
        'export const a = (document: string) => document;\nexport const b = () => ({ document });\n',
        'runs anywhere',
    ],
    'the page through globalThis': [
        COMMAND,
        "export const a = () => (globalThis as any)['document'];\n",
        'runs anywhere',
    ],
    'the page under a name that the file declares': [
        COMMAND,
        'declare const document: any;\nexport const a = () => document.title;\n',
        'runs anywhere',
    ],
    'the page in a type': [COMMAND, 'export type A = HTMLElement;\n', 'runs anywhere'],
    'a name of Node': [COMMAND, 'export const a = () => process.env;\n', 'runs anywhere'],
    'a timer': [COMMAND, 'export const a = (f: () => void) => setTimeout(f, 1);\n', 'runs anywhere'],
    'random ids': [COMMAND, 'export const a = () => crypto.randomUUID();\n', 'runs anywhere'],
    'the place of a module': [COMMAND, 'export const a = () => import.meta.url;\n', 'runs anywhere'],
    'the clock in the core': [COMMAND, 'export const a = () => Date.now();\n', 'runs anywhere'],
    'the clock under another name': [
        COMMAND,
        'const { now } = Date;\nexport const a = () => now();\n',
        'runs anywhere',
    ],
    'the clock, taken whole': [COMMAND, 'const D = Date;\nexport const a = () => D.now();\n', 'runs anywhere'],
    'the clock in place of one that is missing': [
        COMMAND,
        'export const a = (clock?: DateConstructor) => (clock ?? Date).now();\n',
        'runs anywhere',
    ],
    'the clock, given to a name that is there': [
        COMMAND,
        'export const a = (D: DateConstructor) => { D = Date; return D.now(); };\n',
        'runs anywhere',
    ],
    'the date of now in the core': [COMMAND, 'export const a = () => new Date();\n', 'runs anywhere'],
    'chance in the core': [COMMAND, 'export const a = () => Math.random();\n', 'runs anywhere'],
    'chance under another name': [
        COMMAND,
        'const { random: r } = Math;\nexport const a = () => r();\n',
        'runs anywhere',
    ],
    'chance in base': [BASE, 'export const a = () => Math.random();\n', 'runs anywhere'],
    'code made from text': [COMMAND, "export const a = () => new Function('return 1')();\n", 'runs anywhere'],
    'code that runs from text': [COMMAND, 'export const a = (x: string) => eval(x);\n', 'runs anywhere'],
    // what a module does as it loads
    'a module that does something as it loads': [
        SESSION,
        "document.title = 'x';\nexport const a = 1;\n",
        'only declares',
    ],
    'a module that decides something as it loads': [SESSION, 'if (1) {}\nexport const a = 1;\n', 'only declares'],
    'a listener that is added as a constant is made': [
        SESSION,
        "export const a = document.addEventListener('click', () => {});\n",
        'only declares',
    ],
    'a constant that reads the page': [SESSION, 'export const a = { wide: innerWidth > 600 };\n', 'only declares'],
    'a store made in a module': [
        SESSION,
        "import { createStore } from '../../base/index.ts';\nexport const a = createStore(1);\n",
        'only declares',
    ],
    'a function that runs where it stands': [SESSION, 'export const a = (() => 1)();\n', 'only declares'],
    'a class that starts something': [
        SESSION,
        'export class A { static { queueMicrotask(() => {}); } }\n',
        'only declares',
    ],
    'a static field that starts something': [SESSION, 'export class A { static a = fetch("/"); }\n', 'only declares'],
    'a module that waits': [SESSION, 'export const a = await 1;\n', 'only declares'],
    'the switch of the schema library, elsewhere': [
        BASE,
        "import { z } from 'zod';\nexport const a = z.config({ jitless: false });\n",
        'only declares',
    ],
    'the same, as the statement that one module may hold': [BASE, CLEAN['src/base/schema/library.ts'], 'only declares'],
    'something that only has the name of the schema library': [
        SESSION,
        'const z = { go: () => 1 };\nexport const a = z.go();\n',
        'only declares',
    ],
    'a function that a schema made': [
        SESSION,
        "import { z } from '../../base/index.ts';\nconst f = z.function().implement(() => 1);\nexport const a = f();\n",
        'only declares',
    ],
    // what a module keeps
    'a module that keeps a variable': [COMMAND, 'let n = 0;\nexport const a = () => n++;\n', 'no state in a module'],
    'a module that keeps a map': [
        COMMAND,
        'const known = new Map();\nexport const a = (k: string) => known.set(k, 1);\n',
        'no state in a module',
    ],
    'the same map through a second name': [
        COMMAND,
        'const c = new Map();\nexport const a = () => { const d = c; d.set(1, 1); };\n',
        'no state in a module',
    ],
    'a list inside an object of the module': [
        COMMAND,
        'const c = { list: [0] };\nexport const a = () => { const { list } = c; list.push(1); };\n',
        'no state in a module',
    ],
    'the same, by its name': [
        COMMAND,
        'const c = { list: [0] };\nexport const a = () => c.list.push(1);\n',
        'no state in a module',
    ],
    'an object of the module, counted up with ++': [
        COMMAND,
        'const c = { n: 0 };\nexport const a = () => c.n++;\n',
        'no state in a module',
    ],
    'an object of the module, with a field set': [
        COMMAND,
        'const c = { n: 0 };\nexport const a = () => { c.n = 1; };\n',
        'no state in a module',
    ],
    'an object of the module, changed by Object.assign': [
        COMMAND,
        'const c = { n: 0 };\nexport const a = (x: object) => Object.assign(c, x);\n',
        'no state in a module',
    ],
    'an object of the module, given a field by Object.defineProperty': [
        COMMAND,
        "const c = {};\nexport const a = () => Object.defineProperty(c, 'n', { value: 1 });\n",
        'no state in a module',
    ],
    'an object of the module, with a field set past its type': [
        COMMAND,
        'const c = { n: 0 } as const;\nexport const a = () => { (c as any).n = 1; };\n',
        'no state in a module',
    ],
    'a field deleted': [
        COMMAND,
        'const c: Record<string, number> = {};\nexport const a = (x: string) => { delete c[x]; };\n',
        'no state in a module',
    ],
    'a pattern that keeps its place in the text': [
        COMMAND,
        'const word = /a/g;\nexport const a = () => { word.lastIndex = 0; };\n',
        'no state in a module',
    ],
    'a function that keeps its count on itself': [
        COMMAND,
        'export function a() { a.last = 2; }\na.last = 0;\n',
        'no state in a module',
    ],
    'a static field that the class changes': [
        COMMAND,
        'export class A { static n = 0; static up() { A.n++; } }\n',
        'no state in a module',
    ],
    'the same through `this`': [
        COMMAND,
        'export class A { static n = 0; static up() { this.n++; } }\n',
        'no state in a module',
    ],
    'a field of an imported object': [
        COMMAND,
        "import { settings } from '../document/index.ts';\nexport const a = () => { settings.n = 1; };\n",
        'no state in a module',
    ],
};
for (const [name, [file, text, rule]] of Object.entries(VIOLATIONS)) {
    test(`refused: ${name}`, () => {
        const found = check({ [file]: text });
        assert.ok(
            found.some((f) => f.startsWith(`${file}:`) && f.includes(`: layers: ${rule}: `)),
            `expected "${rule}", found: ${found.join('\n') || 'nothing'}`,
        );
    });
}

const counted = (n) => ({ [COMMAND]: `export const a = [${'() => Date.now(),\n'.repeat(n)}];\n` });
const entry = { file: 'src/core/commands/a', rule: 'runs anywhere', count: 1, removedBy: 'D002-4' };

test('the baseline holds a violation, and not a second one behind it', () => {
    assert.deepEqual(check(counted(1), [entry]), []);
    const found = check(counted(2), [entry]);
    assert.equal(found.length, 2);
    assert.match(found[1], /^src\/core\/commands\/a\.ts:2: .* \(2 of this kind, and the baseline holds 1\)$/);
});

test('an entry of the baseline that is no longer true fails', () => {
    const says = (words) => [`src/layers.json:1: layers: the baseline entry "${entry.file}: ${entry.rule}" ${words}`];
    const gone = says('is stale: nothing breaks this rule there. Take it out');
    assert.deepEqual(check({}, [entry]), gone);
    assert.deepEqual(check(counted(0), [entry]), gone);
    assert.deepEqual(check(counted(1), [{ ...entry, count: 2 }]), says('is stale: lower its count to 1'));
    // without a number nobody knows what it holds, and a second entry for the same is one too many
    assert.deepEqual(check(counted(1), [{ ...entry, count: undefined }]), says('is stale: lower its count to 1'));
    assert.deepEqual(check(counted(1), [entry, entry]), gone);
});

test('an entry of the baseline names the work item that removes it', () => {
    for (const removedBy of [undefined, '', 'later', 'D002'])
        assert.deepEqual(check(counted(1), [{ ...entry, removedBy }]), [
            `src/layers.json:1: layers: the baseline entry "${entry.file}: ${entry.rule}" names no work item that removes it`,
        ]);
});

test('the list itself keeps the rules', () => {
    /** @type {[string, object, string][]} */
    const faults = [
        ['base', { imports: ['core.kernel'] }, 'lists core.kernel, which is no earlier layer'],
        ['core.api', { imports: ['core.gone'] }, 'lists core.gone, which is no earlier layer'],
        [
            'client.view',
            { imports: ['base', 'core.document'] },
            'lists core.document: client and hosts reach the core through core.api alone',
        ],
        ['core.commands', { runsIn: 'page' }, 'has to run anywhere, like all of base and core'],
        ['client.shell', { runsIn: 'pages' }, 'runs in "pages", which is none of anywhere, page, node'],
        ['core.document', { packages: ['three'] }, 'may list neither three.js nor Node'],
        ['core.formats', { packages: ['node:fs'] }, 'may list neither three.js nor Node'],
        ['client.shell', { path: 'src/other', free: true }, 'is free, and names no work item that ends it'],
        ['client.shell', { path: 'src/gone', free: 'D002-10' }, 'is free, and its script is gone. Take it out'],
        ['hosts.node', { starts: ['src/hosts/node/a'] }, 'starts src/hosts/node/a, which is no script of it'],
        [
            'hosts.node',
            { starts: ['src/hosts/browser/boot'] },
            'starts src/hosts/browser/boot, which is no script of it',
        ],
    ];
    for (const [id, change, words] of faults) {
        const layers = list.layers.map((l) => (l.id === id ? { ...l, ...change } : l));
        const found = check({ 'src/other.js': 'export const a = 1;\n' }, [], layers).filter((f) =>
            f.startsWith('src/layers.json:'),
        );
        assert.deepEqual(found, [`src/layers.json:1: layers: the layer ${id} ${words}`]);
    }
});
