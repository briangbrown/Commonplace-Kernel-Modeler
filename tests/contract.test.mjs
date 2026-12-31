// Runs the kernel contract suite in Node, on the packages that build/vendor-entry.js puts in vendor.js.
// The cases are in tests/contract/. This file adds that they cover every kernel name the application uses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { before } from 'node:test';
import { verbs } from './contract/behavior.mjs';
import { cases } from './contract/index.mjs';
import { probes } from './contract/probes.mjs';
import { refusalCodes } from './contract/refusal-codes.mjs';
import { kernelImports, kernelUses, lookUp, recorded } from './contract/uses.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const app = read('app.js');
const imports = kernelImports(read('build/vendor-entry.js'));

const kernel = {};
for (const { from, name, as } of imports) {
    const entry = await import(from);
    kernel[as] = name === '*' ? entry : entry[name];
}
const uses = kernelUses(app, imports, kernel.K);
const { kernel: noted, called } = recorded(kernel);
before(() => kernel.K.loadKernel());

const wanted = [...uses, ...imports.filter((i) => i.name !== '*').map((i) => i.as)];
const uncovered = (names) => [...new Set(names)].filter((name) => !called.has(name));

test('every kernel name that Plumbline imports or uses exists', () => {
    assert.deepEqual(imports.filter((i) => kernel[i.as] === undefined), [], 'names the vendor entry imports');
    assert.deepEqual(uses.filter((name) => lookUp(kernel, name) === undefined), [], 'names app.js uses');
});

for (const { name, run } of cases) test(name, () => run(noted));

test('every verb that app.js uses has a history case and its refusal codes stored', () => {
    const isVerb = (name) => { try { return !!kernel.K.refusalCodes(name); } catch { return false; } };
    assert.deepEqual(uses.filter((name) => isVerb(name) && !(verbs.includes(name) && refusalCodes[name])), []);
});

test('every row of the workaround register has a probe', () => {
    const rows = [...read('docs/architecture/kernel-workarounds.md').matchAll(/^\| (\d+) \|(?!.*\bRetired\b)/gm)].map((m) => Number(m[1]));
    assert.deepEqual(probes.map((p) => p.row), rows);
});

// Runs after the cases, because node:test runs the tests of a file in order.
test('the cases call every kernel function, and read every other kernel value, that app.js uses', (t) => {
    t.diagnostic(`${uses.length} kernel names in app.js: ${uses.join(', ')}`);
    assert.deepEqual(uncovered(wanted), []);
});

test('reading a source finds each way to use the kernel, and refuses what it cannot read', () => {
    const usesIn = (line) => kernelUses(`import { K, writeStep, THREE } from './vendor.js';\n${line}\n`, imports, kernel.K).filter((name) => name !== 'writeStep');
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
    ]) assert.deepEqual(usesIn(line), found, line);
    const label = "function a(kind) { const label = { fold: 'Fold' }[kind]; ";
    for (const line of ['const { loft } = K;', 'const kernel = K;', 'K[pick(name)](m);', 'K[name](m);', "K['loft'](m);", 'const { line } = K.draw;', 'K.draw[name](m);',
        `${label}} function b(kind) { K[kind](m); }`, `${label}const b = (kind) => K[kind](m); }`]) assert.throws(() => usesIn(line), /cannot tell/, line);
});

test('a value of the kernel counts as covered once a case reads it', () => {
    const { kernel: copy, called: read } = recorded(kernel);
    assert.deepEqual([...read], []);
    assert.deepEqual([copy.K.MESH_FORMAT_VERSION, copy.K.KERNEL_TOLERANCES.linearRatio], [kernel.K.MESH_FORMAT_VERSION, kernel.K.KERNEL_TOLERANCES.linearRatio]);
    assert.deepEqual([...read].sort(), ['KERNEL_TOLERANCES', 'KERNEL_TOLERANCES.linearRatio', 'MESH_FORMAT_VERSION']);
});
