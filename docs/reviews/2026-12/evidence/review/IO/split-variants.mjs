// Three more bundle measurements, all in memory with the repository's esbuild:
//  1. the app's vendor entry alone, built with --splitting: how many files does the kernel's own
//     use of dynamic import() produce, and how much is fetched at start?
//  2. each format package's OWN code, with the kernel and three marked external (the size of a
//     "one file per format" chunk that reuses the kernel and three the page already has);
//  3. what the base bundle would grow by if it also exported the kernel entry the add-on packages
//     import from (@commonplace-technologies/kernel/step-support).
// Run: node split-variants.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKGS = `${HERE}/pkgs`;
const esbuild = createRequire(process.env.PLUMBLINE + '/')('esbuild');
const common = { bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent', metafile: true };
const gz = (b) => zlib.gzipSync(b, { level: 6 }).length;
const report = {};

{   // 1
    const r = await esbuild.build({ ...common, entryPoints: { vendor: `${HERE}/bundles/vendor-entry.js` }, splitting: true, outdir: `${HERE}/out/split1`, nodePaths: [`${PKGS}/node_modules`] });
    const size = new Map(r.outputFiles.map((f) => [path.basename(f.path), f.contents]));
    const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [path.basename(k), v]));
    const seen = new Set(), stack = ['vendor.js'];
    while (stack.length) { const n = stack.pop(); if (seen.has(n)) continue; seen.add(n); for (const i of outs[n].imports) if (i.kind === 'import-statement') stack.push(path.basename(i.path)); }
    let dyn = 0; for (const o of Object.values(outs)) dyn += o.imports.filter((i) => i.kind === 'dynamic-import').length;
    const all = [...size.values()];
    report.vendorAloneWithSplitting = { files: all.length, totalBytes: all.reduce((a, b) => a + b.length, 0), atStartFiles: seen.size, atStartBytes: [...seen].reduce((a, n) => a + size.get(n).length, 0), atStartGzip: [...seen].reduce((a, n) => a + gz(size.get(n)), 0), dynamicImportEdges: dyn };
}
{   // how many dynamic import() sites the published kernel packages contain
    const count = (dir) => { let n = 0; for (const f of fs.readdirSync(dir, { recursive: true })) if (String(f).endsWith('.js')) n += (fs.readFileSync(path.join(dir, String(f)), 'utf8').match(/\bimport\(/g) || []).length; return n; };
    report.dynamicImportSites = Object.fromEntries(['kernel', 'kernel-step', 'kernel-stl', 'kernel-dxf', 'kernel-ifc', 'kernel-fold'].map((p) => [p, count(`${PKGS}/node_modules/@commonplace-technologies/${p}`)]));
    report.kernelFiles = fs.readdirSync(`${PKGS}/node_modules/@commonplace-technologies/kernel`, { recursive: true }).filter((f) => String(f).endsWith('.js')).length;
}
{   // 2
    const CT = '@commonplace-technologies';
    const ext = [`${CT}/kernel`, `${CT}/kernel/*`, 'three'];
    const own = async (code) => { const r = await esbuild.build({ ...common, stdin: { contents: code, resolveDir: PKGS, loader: 'js' }, external: ext }); const b = r.outputFiles[0].contents; const imports = [...new Set(Object.values(r.metafile.outputs)[0].imports.filter((i) => i.external).map((i) => i.path))]; return { bytes: b.length, gzip: gz(b), importsFromThePage: imports }; };
    report.ownCodeWithKernelAndThreeExternal = {
        'STEP in (readStep)': await own(`export { readStep } from '${CT}/kernel-step';`),
        'STEP out (writeStep)': await own(`export { writeStep } from '${CT}/kernel-step';`),
        'STL in and out (readStl, writeStl)': await own(`export { readStl, writeStl } from '${CT}/kernel-stl';`),
        'STL out only (writeStl)': await own(`export { writeStl } from '${CT}/kernel-stl';`),
        'DXF in and out': await own(`export { readDxf, drawDxf, writeDxf, paperPageDxf } from '${CT}/kernel-dxf';`),
        'IFC in': await own(`export { readIfc, readIfcDocument } from '${CT}/kernel-ifc';`),
        'FOLD in and out': await own(`export { readFold, writeFold } from '${CT}/kernel-fold';`),
        'glTF and GLB out': await own(`export { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';`),
        'USDZ out': await own(`export { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';`),
        'glTF and GLB in': await own(`export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';`),
        'OBJ in': await own(`export { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'; export { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';`),
        'Collada in': await own(`export { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';`),
        'FBX in': await own(`export { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';`),
        '3MF in': await own(`export { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';`),
    };
}
{   // 3
    const BASE = fs.readFileSync(`${HERE}/bundles/vendor-entry.js`, 'utf8');
    const build = async (extra) => (await esbuild.build({ ...common, stdin: { contents: `${BASE}\n${extra}\n`, resolveDir: PKGS, loader: 'js' } })).outputFiles[0].contents;
    const a = await build(''), b = await build(`export * as KSUPPORT from '@commonplace-technologies/kernel/step-support';`);
    report.baseGrowthIfItExportsStepSupport = { bytes: b.length - a.length, gzip: gz(b) - gz(a), baseBytes: a.length };
}
fs.writeFileSync(`${HERE}/out-split-variants.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
