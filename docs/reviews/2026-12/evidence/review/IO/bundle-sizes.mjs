// What each candidate format would add to the bundle the app ships.
// Method: build the app's own vendor entry in memory with the repository's esbuild and the same
// flags as `npm run build`, then build it again with one more import and subtract. Nothing is written
// outside this folder. Packages come from ./pkgs (published 0.2.0 kernel packages, three 0.181.2).
// Run: node bundle-sizes.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKGS = `${HERE}/pkgs`;
const esbuild = createRequire(process.env.PLUMBLINE + '/')('esbuild');

const BASE = fs.readFileSync(process.env.PLUMBLINE + '/build/vendor-entry.js', 'utf8');
async function build(extra = '') {
    const r = await esbuild.build({
        stdin: { contents: `${BASE}\n${extra}\n`, resolveDir: PKGS, sourcefile: 'entry.js', loader: 'js' },
        bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent', metafile: true,
    });
    const bytes = r.outputFiles[0].contents;
    return { bytes: bytes.length, gzip: zlib.gzipSync(bytes, { level: 6 }).length, inputs: r.metafile.inputs, outputs: r.metafile.outputs };
}

const CT = '@commonplace-technologies';
const J = 'three/examples/jsm';
const candidates = [
    ['kernel-step: readStep (STEP import)', `export { readStep } from '${CT}/kernel-step';`],
    ['kernel-stl: writeStl only', `export { writeStl } from '${CT}/kernel-stl';`],
    ['kernel-stl: readStl + writeStl', `export { readStl, writeStl } from '${CT}/kernel-stl';`],
    ['kernel-stl: everything (paperFit, fitSurface, simplifyMesh)', `export * as KSTL from '${CT}/kernel-stl';`],
    ['kernel-dxf: writeDxf + paperPageDxf (DXF out)', `export { writeDxf, paperPageDxf } from '${CT}/kernel-dxf';`],
    ['kernel-dxf: everything (DXF in and out)', `export * as KDXF from '${CT}/kernel-dxf';`],
    ['kernel-ifc: readIfc + readIfcDocument', `export { readIfc, readIfcDocument } from '${CT}/kernel-ifc';`],
    ['kernel-fold: readFold + writeFold', `export { readFold, writeFold } from '${CT}/kernel-fold';`],
    ['kernel-civil: everything', `export * as KCIVIL from '${CT}/kernel-civil';`],
    ['three GLTFExporter (glTF, GLB out)', `export { GLTFExporter } from '${J}/exporters/GLTFExporter.js';`],
    ['three USDZExporter (USDZ out)', `export { USDZExporter } from '${J}/exporters/USDZExporter.js';`],
    ['three OBJExporter', `export { OBJExporter } from '${J}/exporters/OBJExporter.js';`],
    ['three PLYExporter', `export { PLYExporter } from '${J}/exporters/PLYExporter.js';`],
    ['three STLExporter', `export { STLExporter } from '${J}/exporters/STLExporter.js';`],
    ['three DRACOExporter (needs the Draco encoder as well)', `export { DRACOExporter } from '${J}/exporters/DRACOExporter.js';`],
    ['three GLTFLoader (glTF, GLB in)', `export { GLTFLoader } from '${J}/loaders/GLTFLoader.js';`],
    ['three OBJLoader + MTLLoader', `export { OBJLoader } from '${J}/loaders/OBJLoader.js'; export { MTLLoader } from '${J}/loaders/MTLLoader.js';`],
    ['three ColladaLoader (DAE in)', `export { ColladaLoader } from '${J}/loaders/ColladaLoader.js';`],
    ['three FBXLoader', `export { FBXLoader } from '${J}/loaders/FBXLoader.js';`],
    ['three 3MFLoader', `export { ThreeMFLoader } from '${J}/loaders/3MFLoader.js';`],
    ['three STLLoader', `export { STLLoader } from '${J}/loaders/STLLoader.js';`],
    ['three PLYLoader', `export { PLYLoader } from '${J}/loaders/PLYLoader.js';`],
    ['three PCDLoader + XYZLoader (point clouds)', `export { PCDLoader } from '${J}/loaders/PCDLoader.js'; export { XYZLoader } from '${J}/loaders/XYZLoader.js';`],
    ['three SVGLoader (SVG in)', `export { SVGLoader } from '${J}/loaders/SVGLoader.js';`],
    ['three USDLoader (USDZ in, text USD only)', `export { USDLoader } from '${J}/loaders/USDLoader.js';`],
    ['three TDSLoader (3DS in)', `export { TDSLoader } from '${J}/loaders/TDSLoader.js';`],
    ['three SVGRenderer (scene to SVG, painter-sorted)', `export { SVGRenderer } from '${J}/renderers/SVGRenderer.js';`],
];

const report = { method: 'esbuild in memory, --bundle --format=esm --minify --target=es2022; delta against the app\'s own vendor entry', esbuild: esbuild.version };
const base = await build();
report.baseline = { bytes: base.bytes, gzip: base.gzip, shippedVendorJs: fs.statSync(process.env.PLUMBLINE + '/vendor.js').size };
// Where the baseline's bytes come from, by package.
const byPkg = {};
for (const [file, info] of Object.entries(base.outputs[Object.keys(base.outputs)[0]].inputs)) {
    const m = file.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
    const k = m ? m[1] : 'entry';
    byPkg[k] = (byPkg[k] || 0) + info.bytesInOutput;
}
report.baselineByPackage = byPkg;
report.candidates = [];
for (const [name, code] of candidates) {
    try {
        const r = await build(code);
        report.candidates.push({ name, addedBytes: r.bytes - base.bytes, addedGzip: r.gzip - base.gzip });
    } catch (e) { report.candidates.push({ name, error: String(e.message).slice(0, 300) }); }
}

// A code-splitting build: the base entry plus three lazy entries. Does the base stay the same size?
const split = await esbuild.build({
    stdin: undefined,
    entryPoints: { vendor: `${HERE}/bundles/vendor-entry.js`, 'fmt-gltf': `${HERE}/bundles/fmt-gltf.js`, 'fmt-step-in': `${HERE}/bundles/fmt-step-in.js`, 'fmt-ifc': `${HERE}/bundles/fmt-ifc.js`, 'fmt-dxf': `${HERE}/bundles/fmt-dxf.js` },
    bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent', splitting: true, outdir: `${HERE}/out/split`, nodePaths: [`${PKGS}/node_modules`], chunkNames: 'chunk-[hash]',
});
report.splitting = split.outputFiles.map((f) => ({ file: path.basename(f.path), bytes: f.contents.length, gzip: zlib.gzipSync(f.contents, { level: 6 }).length })).sort((a, b) => b.bytes - a.bytes);

fs.writeFileSync(`${HERE}/out-bundle-sizes.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
