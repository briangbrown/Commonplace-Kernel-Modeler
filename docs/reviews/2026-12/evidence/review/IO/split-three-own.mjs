// Own-code size of each three.js exporter/loader when the bare 'three' import is left external
// (that is: reusing the three the page already has). In memory, repository's esbuild.
// Run: node split-three-own.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(process.env.PLUMBLINE + '/')('esbuild');
const bareThree = { name: 'bare-three-external', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', external: true })); } };
const J = 'three/examples/jsm';
const items = {
    'GLTFExporter': `export { GLTFExporter } from '${J}/exporters/GLTFExporter.js';`,
    'USDZExporter': `export { USDZExporter } from '${J}/exporters/USDZExporter.js';`,
    'OBJExporter': `export { OBJExporter } from '${J}/exporters/OBJExporter.js';`,
    'PLYExporter': `export { PLYExporter } from '${J}/exporters/PLYExporter.js';`,
    'STLExporter': `export { STLExporter } from '${J}/exporters/STLExporter.js';`,
    'GLTFLoader': `export { GLTFLoader } from '${J}/loaders/GLTFLoader.js';`,
    'OBJLoader + MTLLoader': `export { OBJLoader } from '${J}/loaders/OBJLoader.js'; export { MTLLoader } from '${J}/loaders/MTLLoader.js';`,
    'ColladaLoader': `export { ColladaLoader } from '${J}/loaders/ColladaLoader.js';`,
    'FBXLoader': `export { FBXLoader } from '${J}/loaders/FBXLoader.js';`,
    '3MFLoader': `export { ThreeMFLoader } from '${J}/loaders/3MFLoader.js';`,
    'STLLoader': `export { STLLoader } from '${J}/loaders/STLLoader.js';`,
    'PLYLoader': `export { PLYLoader } from '${J}/loaders/PLYLoader.js';`,
    'PCDLoader + XYZLoader': `export { PCDLoader } from '${J}/loaders/PCDLoader.js'; export { XYZLoader } from '${J}/loaders/XYZLoader.js';`,
    'SVGLoader': `export { SVGLoader } from '${J}/loaders/SVGLoader.js';`,
    'SVGRenderer': `export { SVGRenderer } from '${J}/renderers/SVGRenderer.js';`,
};
const report = {};
for (const [name, code] of Object.entries(items)) {
    const r = await esbuild.build({ stdin: { contents: code, resolveDir: `${HERE}/pkgs`, loader: 'js' }, bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent', metafile: true, plugins: [bareThree] });
    const b = r.outputFiles[0].contents;
    const inputs = Object.keys(Object.values(r.metafile.outputs)[0].inputs).map((f) => f.replace(/^.*node_modules\//, '')).filter((f) => !f.startsWith('<'));
    report[name] = { bytes: b.length, gzip: zlib.gzipSync(b, { level: 6 }).length, bundledFiles: inputs.filter((f) => !f.includes(name.split(' ')[0])) };
}
fs.writeFileSync(`${HERE}/out-split-three-own.json`, JSON.stringify(report, null, 2));
for (const [k, v] of Object.entries(report)) console.log(k.padEnd(24), String(v.bytes).padStart(7), 'bytes', String(v.gzip).padStart(6), 'gzip  also bundles:', v.bundledFiles.join(', ') || '-');
