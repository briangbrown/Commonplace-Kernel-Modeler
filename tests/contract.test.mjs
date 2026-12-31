// Runs the kernel contract suite in Node, on the packages that build/vendor-entry.js puts in vendor.js.
// The cases are in tests/contract/. This file adds that they cover every kernel name the application uses, and the
// upgrade gate: one version of all kernel packages, and the names they had when somebody last looked (ADR-0019).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test, { before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { verbs } from './contract/behavior.mjs';
import { cases } from './contract/index.mjs';
import {
    app,
    currentNames,
    failed,
    imports,
    kernel,
    kernelFrom,
    loadEntries,
    read,
    usedNames,
    uses,
    versionPlaces,
} from './contract/installed.mjs';
import { probes } from './contract/probes.mjs';
import { refusalCodes } from './contract/stored-codes.mjs';
import { names as storedNames } from './contract/stored-names.mjs';
import { nameChanges, UPDATE, versionProblems } from './contract/upgrade.mjs';
import { entryNames, kernelUses, lookUp, recorded, verbsAmong } from './contract/uses.mjs';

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
        'Upgrade all kernel packages together, to one exact version, then run `npm install` and `npm run build` (ADR-0019).',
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
        'names the vendor entry imports',
    );
    assert.deepEqual(
        uses.filter((name) => lookUp(kernel, name) === undefined),
        [],
        'names app.js uses',
    );
});

for (const { name, run } of cases) test(name, () => run(noted));

test('every verb that app.js uses has a history case and its refusal codes stored', () => {
    assert.deepEqual(
        verbsAmong(uses, kernel.K).filter((name) => !(verbs.includes(name) && refusalCodes[name])),
        [],
    );
});

test('every live entry of the workaround register has a probe', () => {
    const entries = read('docs/architecture/kernel-workarounds.md')
        .split(/^## (?=Workaround \d+:)/m)
        .slice(1)
        .filter((entry) => !/^\| Status \| Retired\b/m.test(entry));
    const rows = entries.map((entry) => Number(entry.match(/\d+/)[0]));
    assert.deepEqual(
        probes.map((p) => p.row),
        rows,
    );
});

// Runs after the cases, because node:test runs the tests of a file in order.
test('the cases call every kernel function, and read every other kernel value, that app.js uses', (t) => {
    t.diagnostic(`${uses.length} kernel names in app.js: ${uses.join(', ')}`);
    assert.deepEqual(uncovered(wanted), []);
});

test('reading a source finds each way to use the kernel, and refuses what it cannot read', () => {
    const usesIn = (line) =>
        kernelUses(`import { K, writeStep, THREE } from './vendor.js';\n${line}\n`, imports, kernel.K).filter(
            (name) => name !== 'writeStep',
        );
    for (const [line, found] of [
        ['await K.loft(m, { a });', ['loft']],
        ['K.draw.ellipse(m, {});', ['draw.ellipse']],
        ['const near = part.q.projectToFace(id, p);', ['query().projectToFace']],
        ['const c = ctx(), qq = c.part.q; qq.pickEdge(o, d);', ['query().pickEdge']],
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
        return nameChanges({ [main]: had }, { [main]: names }, { [main]: kernelUses(app, imports, K, gone) });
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
        kernelUses("import { K } from './vendor.js';\nK.draw(m);\n", imports, { ...K, draw: () => 1 }, [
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
