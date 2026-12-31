// If the bundle were built with code splitting, what would the browser fetch at start, and what
// would each format cost when first used?
// Method: esbuild (the repository's own, in memory) with --splitting over the app's vendor entry plus
// one small entry per format family (./bundles/fmt-*.js). For each entry, the static-import closure of
// its output file is summed. "Lazy cost" of a format = bytes in its closure that are not in the
// closure of the base entry. Nothing is written to disk.
// Run: node split-closure.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(process.env.PLUMBLINE + '/')('esbuild');
const entries = { vendor: 'vendor-entry.js', 'fmt-gltf': 'fmt-gltf.js', 'fmt-step-in': 'fmt-step-in.js', 'fmt-ifc': 'fmt-ifc.js', 'fmt-dxf': 'fmt-dxf.js' };

const r = await esbuild.build({
    entryPoints: Object.fromEntries(Object.entries(entries).map(([k, f]) => [k, `${HERE}/bundles/${f}`])),
    bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent',
    splitting: true, outdir: `${HERE}/out/split`, nodePaths: [`${HERE}/pkgs/node_modules`], chunkNames: 'chunk-[hash]', metafile: true,
});
const size = new Map(r.outputFiles.map((f) => [path.basename(f.path), { bytes: f.contents.length, gzip: zlib.gzipSync(f.contents, { level: 6 }).length }]));
const outputs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [path.basename(k), v]));
const closure = (name) => {
    const seen = new Set(), stack = [name];
    while (stack.length) {
        const n = stack.pop(); if (seen.has(n)) continue; seen.add(n);
        for (const imp of outputs[n].imports) if (imp.kind === 'import-statement') stack.push(path.basename(imp.path));
    }
    return seen;
};
const sum = (set) => [...set].reduce((a, n) => ({ bytes: a.bytes + size.get(n).bytes, gzip: a.gzip + size.get(n).gzip }), { bytes: 0, gzip: 0 });
const base = closure('vendor.js');
const report = { files: r.outputFiles.length, atStart: { files: base.size, ...sum(base) }, formats: {} };
for (const k of Object.keys(entries)) {
    if (k === 'vendor') continue;
    const c = closure(`${k}.js`), extra = new Set([...c].filter((n) => !base.has(n)));
    report.formats[k] = { filesFetchedOnFirstUse: extra.size, ...sum(extra), dynamicImportsInside: outputs[`${k}.js`].imports.filter((i) => i.kind === 'dynamic-import').length };
}
report.note = 'atStart is what a page importing only the base entry fetches; each format is what its first use adds on top';
fs.writeFileSync(`${HERE}/out-split-closure.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
