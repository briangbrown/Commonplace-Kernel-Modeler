// Runs the kernel contract suite in Node, on the packages that src/packages.ts names.
// The cases are in tests/contract/. This file adds that they cover every kernel name the application uses, and the
// upgrade gate: one version of all kernel packages, and the names they had when somebody last looked (ADR-0019).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test, { before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EDITS, REFUSALS, refusalOf, rowsFor } from '../src/core/kernel/codes.ts';
import { verbs } from './contract/behavior.mjs';
import { cases } from './contract/index.mjs';
import {
    currentNames,
    failed,
    imports,
    kernel,
    kernelFrom,
    loadEntries,
    read,
    sources,
    usedNames,
    uses,
    usesIn,
    versionPlaces,
} from './contract/installed.mjs';
import { probes } from './contract/probes.mjs';
import { refusalCodes } from './contract/stored-codes.mjs';
import { names as storedNames } from './contract/stored-names.mjs';
import { nameChanges, UPDATE, versionProblems } from './contract/upgrade.mjs';
import { entryNames, kernelUses, lookUp, reachesKernel, recorded, verbsAmong } from './contract/uses.mjs';

const { kernel: noted, called } = recorded(kernel);
// without it the cases fail one by one, and the test of the stored names still says what went
before(() => kernel.K.loadKernel?.());

const wanted = [...uses, ...imports.filter((i) => i.name !== '*').map((i) => i.as)];
const uncovered = (names) => [...new Set(names)].filter((name) => !called.has(name));
/** Fails with one line for each sentence. */
const none = (sentences, then) => assert.ok(!sentences.length, `\n${[...sentences, then].join('\n')}`);

test('all kernel packages have one exact version, everywhere it is written', () => {
    none(
        versionProblems(versionPlaces()),
        'Upgrade all kernel packages together, to one exact version, then run `npm install` (ADR-0019).',
    );
});

test('the kernel packages have the names they had when somebody last looked', () => {
    none(
        nameChanges(storedNames, currentNames, usedNames, failed),
        `Look at each change, then store the list with \`${UPDATE}\` and commit it (D003).`,
    );
});

test('every kernel name that Plumbline imports or uses exists', () => {
    assert.deepEqual(
        imports.filter((i) => kernel[i.as] === undefined),
        [],
        'names src/packages.ts imports',
    );
    assert.deepEqual(
        uses.filter((name) => lookUp(kernel, name) === undefined),
        [],
        'names Plumbline uses',
    );
});

for (const { name, run } of cases) test(name, () => run(noted));

test('every verb that Plumbline uses has a history case and its refusal codes stored', () => {
    assert.deepEqual(
        verbsAmong(uses, kernel.K).filter((name) => !(verbs.includes(name) && refusalCodes[name])),
        [],
    );
});

/** The adapter's edits with the verbs that each runs, and its rows. */
const edits = /** @type {[import('../src/core/kernel/codes.ts').EditName, readonly any[]][]} */ (Object.entries(EDITS)),
    rows = /** @type {[string, import('../src/core/kernel/codes.ts').Row][]} */ (Object.entries(REFUSALS));

test('the code table has one place for every code that an edit can be refused with, and no other', () => {
    const { refusalCodes: codesOf } = kernel.K;
    const unplaced = edits.flatMap(([edit, its]) =>
        its.flatMap((verb) =>
            codesOf(verb)
                .filter((code) => rowsFor(edit, verb, code).length !== 1)
                .map((code) => `${edit}, ${verb}, ${code}: ${rowsFor(edit, verb, code).join(', ') || 'no place'}`),
        ),
    );
    none(unplaced, 'Give each of these codes its one place in src/core/kernel/codes.ts (D003).');
    const extra = rows.flatMap(([name, { from, only }]) => {
        const met = new Set((only ?? Object.keys(EDITS)).flatMap((e) => (EDITS[e] ?? [e]).flatMap((v) => codesOf(v))));
        return from.filter((code) => !met.has(code)).map((code) => `${name}: ${code}`);
    });
    none(extra, 'No verb of these edits gives these codes: take them out of src/core/kernel/codes.ts.');
    assert.deepEqual(
        [...new Set(edits.flatMap(([, its]) => its))].sort(),
        verbsAmong(uses, kernel.K).sort(),
        'the verbs of the table are those in use',
    );
});

test('a code has the kind that the kernel gives it, except these', () => {
    const KINDS = {
        operands: 'input',
        reference: 'stale',
        geometry: 'geometry',
        loading: 'unavailable',
        internal: 'fault',
    };
    // A wrong call, which the kernel puts down to the model; what only a defect of Plumbline can cause, or what a user's
    // own edit causes, which the kernel puts down to the call or to itself.
    const ours = {
        input: [
            'center-off-host',
            'full-turn',
            'invalid-sweep',
            'mixed-selection',
            'non-planar-base',
            'normal-off-host',
            'not-a-chain',
            'not-a-rectangle',
            'not-a-ruled-host',
            'not-affine',
            'not-rigid',
            'nothing-to-offset',
            'nothing-to-transform',
            'rim-off-plane',
            'same-operand',
            'start-off-plane',
            'unsupported-geometry',
            'zero-normal',
        ],
        fault: ['not-committed', 'read-only-context'],
        geometry: ['invalid-solid', 'postcondition-refused'],
    };
    const found = {};
    for (const [, { kind, from }] of rows) {
        const other = from.filter((code) => KINDS[kernel.K.refusalKind(code)] !== kind);
        if (other.length) found[kind] = [...(found[kind] ?? []), ...other].sort();
    }
    assert.deepEqual(found, ours);
});

test('a refusal holds the values of its row in meters, and a limit that the kernel has only in its sentence', async () => {
    const { K } = kernel,
        model = new K.Model(),
        made = await K.draw.rectangle(model, {
            corners: [
                [0, 0, 0],
                [2.4691357, 0, 0],
                [2.4691357, 3, 0],
                [0, 3, 0],
            ],
        }),
        inset = await K.offset(model, { mode: 'inset', faceIds: made.created.faces, distance: 5 });
    const { code, kind, data, kernel: words } = refusalOf('insetFace', 'offset', inset.error, { distance: 5 });
    assert.deepEqual([code, kind, data], ['geometry.inset-too-deep', 'geometry', { distance: 5, limit: 1.23456785 }]);
    assert.deepEqual([words.verb, words.code, words.message], ['offset', 'too-far', inset.error.message]);

    const far = { code: 'too-far', message: 'The most this face allows is about 3 m.', kind: 'geometry' };
    assert.deepEqual(refusalOf('pushFace', 'offset', { ...far, stops: [-2, 5] }).data, { stops: [-2, 5], limit: 2 });
    assert.equal(refusalOf('pushFace', 'offset', far).code, 'geometry.too-far');
    // `transformEntities` writes its numbers as the language of the browser does, so nothing is read from them
    const moved = refusalOf('transform', 'transformEntities', far, { distance: 9 });
    assert.deepEqual([moved.code, moved.data], ['geometry.out-of-range', {}]);
});

test('a code that is not in the table keeps the kernel’s own sentence and kind', () => {
    const error = { code: 'brand-new', message: 'The kernel says why.', kind: 'internal', cause: 'deep inside' };
    assert.deepEqual(refusalOf('pushFace', 'offset', error, { distance: 1 }), {
        code: 'geometry.unlisted',
        kind: 'fault',
        data: {},
        kernel: { verb: 'offset', code: 'brand-new', message: 'The kernel says why.', cause: 'deep inside' },
    });
    assert.equal(
        Object.hasOwn(REFUSALS, 'geometry.unlisted'),
        false,
        'it is no row, so the catalog has no text for it',
    );
    assert.equal(refusalOf('erase', 'erase', { ...error, kind: 'a new kind' }).kind, 'geometry');
});

test('undo, redo, the history of a model and its saved form are asked for only in the adapter', () => {
    for (const [name, place] of [
        ['undo', 'geometry'],
        ['redo', 'geometry'],
        ['saveModel', 'geometry'],
        ['MeshHistory', 'models'],
    ])
        assert.deepEqual(
            Object.keys(usesIn).filter((file) => usesIn[file].includes(name)),
            [`src/core/kernel/${place}.ts`],
            name,
        );
});

test('every live entry of the workaround register has a probe', () => {
    const entries = read('docs/architecture/kernel-workarounds.md')
        .split(/^## (?=Workaround \d+:)/m)
        .slice(1)
        .filter((entry) => !/^\| Status \| Retired\b/m.test(entry));
    const rows = entries.map((entry) => Number(entry.match(/\d+/)[0]));
    assert.deepEqual([...new Set(probes.map((p) => p.row))], rows);
});

// Runs after the cases, because node:test runs the tests of a file in order.
test('the cases call every kernel function, and read every other kernel value, that Plumbline uses', (t) => {
    t.diagnostic(`${uses.length} kernel names in app.js: ${uses.join(', ')}`);
    assert.deepEqual(uncovered(wanted), []);
});

test('reading a source finds each way to use the kernel, and refuses what it cannot read', () => {
    const usesIn = (line) =>
        kernelUses(`import { K, writeStep, THREE } from './packages.ts';\n${line}\n`, imports, kernel.K).filter(
            (name) => name !== 'writeStep',
        );
    for (const [line, found] of [
        ['await K.loft(m, { a });', ['loft']],
        ['K.draw.ellipse(m, {});', ['draw.ellipse']],
        ['const near = part.q.projectToFace(id, p);', ['query().projectToFace']],
        ['const c = ctx(), qq = c.part.q; qq.pickEdge(o, d);', ['query().pickEdge']],
        ['const qq = copyOf(c.part).q; qq.pickEdge(o, d);', ['query().pickEdge']],
        ['const found = facesIn(c.part.q); if (found.length) found.map(f);', []],
        ['const qq = K.query(m); qq?.vertexRing(v);', ['query', 'query().vertexRing']],
        ['K.tessellate(f(m)).isocurves();', ['tessellate', 'tessellate().isocurves']],
        ["const label = { fold: 'Fold', skin: 'Skin' }[kind]; K[kind](m);", ['fold', 'skin']],
        ['const copy = part.model.clone();', ['Model.clone']],
        ['K.query(m)\n    .projectToFace(id, p);', ['query', 'query().projectToFace']],
        ['const { projectToFace } = part.q;', ['query().projectToFace']],
        ['const { q: held } = doc.root; held.vertexRing(1);', ['query().vertexRing']],
        ['const pick = (query, id) => query.projectToFace(id, p);', ['query().projectToFace']],
        ["part.q['vertexRing'](v);", ['query().vertexRing']],
        ['const t = K.tessellate(m); return t.isocurves();', ['tessellate', 'tessellate().isocurves']],
        ['K\n    .loft(m, {});', ['loft']],
        ['window.plumbline.K.loft(m, {});', ['loft']],
        ['const v = K.MESH_FORMAT_VERSION.slice(0, 4);', ['MESH_FORMAT_VERSION']],
        ['const d = K.KERNEL_TOLERANCES.linearRatio;', ['KERNEL_TOLERANCES.linearRatio']],
        ['const r = await K.gone(m);', ['gone']],
    ])
        assert.deepEqual(usesIn(line), found, line);
    const label = "function a(kind) { const label = { fold: 'Fold' }[kind]; ";
    for (const line of [
        'const { loft } = K;',
        'const kernel = K;',
        'K[pick(name)](m);',
        'K[name](m);',
        "K['loft'](m);",
        'const { line } = K.draw;',
        'K.draw[name](m);',
        `${label}} function b(kind) { K[kind](m); }`,
        `${label}const b = (kind) => K[kind](m); }`,
    ])
        assert.throws(() => usesIn(line), /cannot tell/, line);
});

test('every script that gets the kernel is read, and one that gets it in another way is refused', () => {
    assert.deepEqual(Object.keys(sources).sort(), [
        'src/app.js',
        'src/core/kernel/geometry.ts',
        'src/core/kernel/models.ts',
        'src/core/kernel/start.ts',
        'src/hosts/browser/runner-worker.js',
    ]);
    const types = "import type * as Kernel from '@commonplace-technologies/kernel';\n",
        given = '({ kernel: K }: { kernel: KernelModule })';
    for (const [text, found] of /** @type {[string, boolean][]} */ ([
        ["import { K } from './packages.ts';", true],
        ["import * as K from '@commonplace-technologies/kernel';", true],
        [`${types}export const f = ${given} => K.loft;`, true],
        [`import { f, type KernelModule } from './f.ts';\nexport const g = ${given} => f({ kernel: K });`, true],
        [`${types}export type Model = Kernel.Model;`, false],
        ["import { z } from './packages.ts';", false],
        ['export const f = ({ model }, r) => ({ model, of: r.model });', false], // the reader hands models on
    ]))
        assert.equal(reachesKernel('a file', text), found, text);
    // what the adapter hands out is enough to call the kernel, without its name
    for (const [text, name] of [
        ["export const f = (part) => part.q.projectToFace('x', p);", 'query().projectToFace'],
        ['export const f = ({ q }) => q.projectToFace(id, p);', 'query().projectToFace'],
        ['export const f = (q) => q.projectToFace(id, p);', 'query().projectToFace'],
        ['export const f = (g, id) => g.query(id).projectToFace(id, p);', 'query().projectToFace'],
        ['export const f = (g, id) => g.modelOf(id).clone();', 'Model.clone'],
        ['export const f = (part) => part.model.clone();', 'Model.clone'],
        ["export const f = (tx, part) => tx.k(part, 'combine', (m) => m.clone(), 'unite');", 'Model.clone'],
        ["export const f = (g, id) => g.one(id, 'erase', (m) => m.clone());", 'Model.clone'],
    ]) {
        assert.equal(reachesKernel('a file', text), true, text);
        assert.deepEqual(kernelUses(text, imports, kernel.K), [name], text);
    }
    for (const text of [
        "import * as Kern from '@commonplace-technologies/kernel';",
        "import { loft } from '@commonplace-technologies/kernel';",
        "export * from '@commonplace-technologies/kernel-step';",
        "import { K } from '../packages.ts';\nconst { loft } = K;",
        `${types}export const f = (kernel: KernelModule) => kernel.loft;`,
        `${types}export const f = (kernel: typeof Kernel) => kernel.loft;`,
        `${types}export const f = ({ loft }: typeof Kernel) => loft;`,
        `${types}export const f = ({ kernel: K }: { kernel: typeof Kernel }) => K.loft;`,
        `${types}export const f = ${given} => K.loft; export const g = (k: KernelModule) => k.sheet;`,
        "import type { KernelModule } from './f.ts';\nexport const f = (kernel: KernelModule) => kernel.loft;",
        'export const f = (c) => c.K.loft;',
        'export const f = (c) => { const { loft } = c.K; loft(); };',
        'export const f = ({ kernel: K }) => K?.loft;',
        'export const f = ({ K }) => K.loft;',
    ])
        assert.throws(() => reachesKernel('a file', text), /^Error: a file gets the kernel in a way/, text);
});

test('a value of the kernel counts as covered once a case reads it', () => {
    const { kernel: copy, called: read } = recorded(kernel);
    assert.deepEqual([...read], []);
    assert.deepEqual(
        [copy.K.MESH_FORMAT_VERSION, copy.K.KERNEL_TOLERANCES.linearRatio],
        [kernel.K.MESH_FORMAT_VERSION, kernel.K.KERNEL_TOLERANCES.linearRatio],
    );
    assert.deepEqual([...read].sort(), ['KERNEL_TOLERANCES', 'KERNEL_TOLERANCES.linearRatio', 'MESH_FORMAT_VERSION']);
});

test('the upgrade gate says which version differs, and accepts one exact version', () => {
    const k = '@commonplace-technologies/kernel',
        step = `${k}-step`,
        packages = [k, step];
    const check = (
        manifest,
        lock = [
            [k, '0.2.0'],
            [step, '0.2.0'],
        ],
    ) =>
        versionProblems([
            { where: 'package.json', packages, versions: manifest },
            { where: 'package-lock.json', packages, versions: lock },
        ]);
    assert.deepEqual(
        check([
            [k, '0.2.0'],
            [step, '0.2.0'],
        ]),
        [],
    );
    assert.deepEqual(
        check([
            [k, '0.2.0'],
            [step, '0.2.1'],
        ]),
        [`package.json has ${step} at 0.2.1, but package.json has ${k} at 0.2.0.`],
    );
    assert.deepEqual(
        check(
            [
                [k, '0.2.0'],
                [step, '0.2.0'],
            ],
            [
                [k, '0.2.0'],
                [step, '0.2.0'],
                [k, '0.2.1'],
            ],
        ),
        [`package-lock.json has ${k} at 0.2.1, but package.json has ${k} at 0.2.0.`],
    );
    assert.deepEqual(check([[k, '0.2.0']]), [`package.json does not name ${step}.`]);
    for (const range of ['^0.2.0', '~0.2.0', '0.2', '0.2.x', 'latest', '>=0.2.0 <0.3.0', 'npm:other@0.2.0', undefined])
        assert.deepEqual(
            check([
                [k, '0.2.0'],
                [step, range],
            ]),
            [`package.json has ${step} at "${range}", which is not one exact version.`],
        );
});

test('the upgrade gate names each kernel name that Plumbline uses and an upgrade takes away', () => {
    const main = imports.find((i) => i.name === '*').from,
        had = currentNames[main];
    /** What the gate says when the main entry becomes this. */
    const changes = (K) => {
        const names = entryNames(main, K),
            gone = had.filter((n) => !names.includes(n));
        const used = Object.values(sources).flatMap((text) => kernelUses(text, imports, K, gone));
        return nameChanges({ [main]: had }, { [main]: names }, { [main]: [...new Set(used)] });
    };
    const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));
    const broken = (name) => `${main} no longer has ${name}, and Plumbline uses it: change that code.`;
    const { K } = kernel;
    assert.deepEqual(changes(K), []);

    const own = uses.filter((name) => Object.hasOwn(K, name));
    assert.ok(own.includes('Model') && own.includes('query'), own.join(' '));
    for (const name of own) assert.ok(changes(without(K, name)).includes(broken(name)), name);
    assert.ok(changes({ ...K, draw: without(K.draw, 'line') }).includes(broken('draw.line')));
    // the whole of a group, and of the main entry: what Plumbline uses of it is never called unused
    const inDraw = had.filter((name) => /^draw\b/.test(name)),
        usedOfDraw = uses.filter((name) => name.startsWith('draw.'));
    assert.ok(usedOfDraw.length > 1, usedOfDraw.join(' '));
    assert.deepEqual(
        changes(without(K, 'draw')).sort(),
        inDraw
            .map((name) =>
                name === 'draw' || usedOfDraw.includes(name)
                    ? broken(name)
                    : `${main} no longer has ${name}. Plumbline does not use it.`,
            )
            .sort(),
    );
    const nothing = changes(kernelFrom({}).K);
    for (const name of uses.filter((n) => had.includes(n))) assert.ok(nothing.includes(broken(name)), name);
    // a group that becomes a function, in an application that already calls it
    assert.ok(
        kernelUses("import { K } from './packages.ts';\nK.draw(m);\n", imports, { ...K, draw: () => 1 }, [
            'draw.line',
        ]).includes('draw'),
    );
    // a function of a query and a field of a frame, each hidden from the object that has it
    const hide = (object, key) => {
        const copy = Object.create(null);
        for (let at = object; at && at !== Object.prototype; at = Object.getPrototypeOf(at))
            for (const name of Object.getOwnPropertyNames(at))
                if (name !== key)
                    copy[name] ??= typeof object[name] === 'function' ? object[name].bind(object) : object[name];
        return copy;
    };
    assert.ok(changes({ ...K, query: (m) => hide(K.query(m), 'pickFace') }).includes(broken('query().pickFace')));
    const tessellate = (m) =>
        Object.assign(hide(K.tessellate(m), 'frame'), { frame: (o) => hide(K.tessellate(m).frame(o), 'faces') });
    assert.ok(changes({ ...K, tessellate }).includes(broken('tessellate().frame().faces')));

    const unused = Object.keys(K).find((name) => typeof K[name] === 'function' && !uses.includes(name));
    assert.deepEqual(changes(without(K, unused)), [`${main} no longer has ${unused}. Plumbline does not use it.`]);
    assert.deepEqual(changes({ ...K, inNoKernel: () => 1 }), [`${main} now has inNoKernel.`]);
});

test('the upgrade gate skips entries that are not JavaScript, and names one that cannot be loaded', async () => {
    const load = async (entry) => {
        if (entry === 'kernel/react') throw new Error("Cannot find package 'react'\nand more");
        if (!['kernel', 'kernel/math'].includes(entry)) throw new Error(`${entry} is not to be loaded`);
        return { entry };
    };
    const { loaded, failed: reasons } = await loadEntries(
        'kernel',
        {
            '.': { types: './index.d.ts', import: './index.js' },
            './math': './math.mjs',
            './react': { node: { import: './react.js' } },
            './package.json': './package.json',
            './style': { default: './style.css' },
            './types': { types: './types.d.ts' },
            './internal': null,
            './parts/*': './parts/*.js',
        },
        load,
    );
    assert.deepEqual(loaded, { kernel: { entry: 'kernel' }, 'kernel/math': { entry: 'kernel/math' } });
    assert.deepEqual(reasons, { 'kernel/react': "Cannot find package 'react'" });

    const now = { 'kernel/react': null };
    assert.deepEqual(nameChanges({}, now, {}, reasons), ["kernel/react cannot be loaded: Cannot find package 'react'"]);
    assert.deepEqual(nameChanges(now, now, {}, reasons), [], 'once it is stored');
    assert.deepEqual(nameChanges({ 'kernel/react': ['view'] }, now, { 'kernel/react': ['view'] }, reasons), [
        "kernel/react cannot be loaded: Cannot find package 'react'",
        'kernel/react no longer has view, and Plumbline uses it: change that code.',
    ]);
});

test('the stored lists are not updated in CI', () => {
    const { status, stderr } = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('./contract/update.mjs', import.meta.url))],
        { env: { ...process.env, CI: 'true' }, encoding: 'utf8' },
    );
    assert.equal(status, 1);
    assert.match(stderr, /not updated in CI/);
});
