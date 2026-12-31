// Can the document be exported as GLB and USDZ from the triangles the app already draws, without
// touching kernel geometry and under the production content security policy?
// The test serves the repository read-only with its production headers, plus ONE extra file kept in
// memory: three's GLTFExporter and USDZExporter bundled by the repository's esbuild (with its own
// copy of three, which is enough for a feasibility test). The page imports that file lazily, builds
// an export scene from each part's display buffers (one geometry per definition, one node per
// group, Z-up turned to Y-up at the root) and runs both exporters.
// Also checks that a same-origin module worker starts under the policy, and times K.validate.
// Run: node gltf-usdz-feasibility.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = process.env.PLUMBLINE;
const require = createRequire(REPO + '/');
const esbuild = require('esbuild');
const { chromium } = require('playwright');

const chunk = (await esbuild.build({
    stdin: { contents: `export { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';\nexport { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';\nexport * as THREE from 'three';`, resolveDir: `${HERE}/pkgs`, loader: 'js' },
    bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', write: false, logLevel: 'silent',
})).outputFiles[0].contents;
const workerSrc = `self.postMessage('started');`;

const H = Object.fromEntries(fs.readFileSync(`${REPO}/_headers`, 'utf8').split('\n').filter((l) => /^\s+\S+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/__io/fmt.js') { res.writeHead(200, { ...H, 'content-type': 'text/javascript' }); res.end(chunk); return; }
    if (url === '/__io/worker.js') { res.writeHead(200, { ...H, 'content-type': 'text/javascript' }); res.end(workerSrc); return; }
    const file = path.join(REPO, url.replace(/^\/$/, '/index.html'));
    if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { ...H, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`.slice(0, 220)); });
await page.goto(base + '?sample');
await page.evaluate(() => window.plumbline.ready);

const res = await page.evaluate(async () => {
    const P = window.plumbline, out = {};
    const t0 = performance.now();
    const F = await import('/__io/fmt.js');
    out.lazyImportMs = +(performance.now() - t0).toFixed(1);
    const T = F.THREE;
    // The export scene: display buffers only.
    const build = () => {
        const root = new T.Group(); root.name = 'plumbline-model';
        root.rotation.x = -Math.PI / 2;                      // the app is Z up; glTF and USD are Y up
        const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: T.DoubleSide, name: 'Paint' });
        const geoOf = new Map();
        const geometry = (part) => {
            if (!geoOf.has(part)) {
                const src = part.geo.faces, g = new T.BufferGeometry();
                for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new T.BufferAttribute(src.getAttribute(k).array, 3));
                geoOf.set(part, g);
            }
            return geoOf.get(part);
        };
        if (P.doc.root.geo?.count) { const m = new T.Mesh(geometry(P.doc.root), material); m.name = 'Model'; root.add(m); }
        for (const inst of P.doc.insts) {
            const part = P.defOf(inst).part; if (!part.geo?.count) continue;
            const m = new T.Mesh(geometry(part), material); m.name = P.defOf(inst).name;
            m.matrixAutoUpdate = false; m.matrix.fromArray(inst.matrix.elements); m.matrix.decompose(m.position, m.quaternion, m.scale);
            root.add(m);
        }
        root.updateMatrixWorld(true);
        return { root, geometries: geoOf.size };
    };
    const { root, geometries } = build();
    out.scene = { nodes: root.children.length, distinctGeometries: geometries };
    // GLB
    {
        const a = performance.now();
        const glb = await new F.GLTFExporter().parseAsync(root, { binary: true });
        out.glb = { ms: +(performance.now() - a).toFixed(1), bytes: glb.byteLength };
        const dv = new DataView(glb), jsonLen = dv.getUint32(12, true);
        const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen)));
        out.glb.json = { version: json.asset?.version, generator: json.asset?.generator, nodes: json.nodes.length, meshes: json.meshes.length, materials: json.materials.length, accessors: json.accessors.length, nodeNames: json.nodes.map((n) => n.name), attributes: Object.keys(json.meshes[0].primitives[0].attributes), rootRotation: json.nodes.find((n) => n.name === 'plumbline-model')?.rotation?.map((v) => +v.toFixed(4)) ?? null, extensionsUsed: json.extensionsUsed || [] };
        out.glbBase64 = btoa(String.fromCharCode(...new Uint8Array(glb)));
    }
    // glTF as JSON text (embedded buffers), for size comparison
    {
        const gltf = await new F.GLTFExporter().parseAsync(build().root, { binary: false });
        out.gltfJsonBytes = JSON.stringify(gltf).length;
    }
    // USDZ
    try {
        const a = performance.now();
        const usdz = await new F.USDZExporter().parseAsync(build().root, { quickLookCompatible: true });
        const bytes = new Uint8Array(usdz.buffer ?? usdz);
        out.usdz = { ms: +(performance.now() - a).toFixed(1), bytes: bytes.length, startsWithZip: bytes[0] === 0x50 && bytes[1] === 0x4b };
        const text = new TextDecoder('latin1').decode(bytes);
        out.usdz.files = [...text.matchAll(/(model\.usda|geometries\/Geometry_\d+\.usda|textures\/[\w.]+)/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
        out.usdz.upAxis = (text.match(/upAxis = "(\w)"/) || [])[1]; out.usdz.metersPerUnit = (text.match(/metersPerUnit = ([\d.]+)/) || [])[1];
        out.usdz.displayColor = /primvars:displayColor/.test(text);
    } catch (e) { out.usdz = { error: String(e?.message || e) }; }
    // A same-origin module worker under the policy
    out.sameOriginWorker = await new Promise((resolve) => { try { const w = new Worker('/__io/worker.js', { type: 'module' }); w.onmessage = (e) => { resolve('allowed: ' + e.data); w.terminate(); }; w.onerror = () => resolve('blocked'); setTimeout(() => resolve('no answer in 3 s'), 3000); } catch (e) { resolve('threw ' + e.message); } });
    // What a validation pass on open would cost
    {
        const a = performance.now(); let problems = 0, parts = 0;
        for (const part of [P.doc.root, ...[...P.doc.defs.values()].map((d) => d.part)]) { const v = P.K.validate(part.model); problems += v.problems?.length ?? 0; parts++; }
        out.validate = { parts, problems, ms: +(performance.now() - a).toFixed(1) };
    }
    return out;
});
fs.mkdirSync(`${HERE}/out`, { recursive: true });
fs.writeFileSync(`${HERE}/out/sample.glb`, Buffer.from(res.glbBase64, 'base64')); delete res.glbBase64;
res.chunk = { bytes: chunk.length, gzip: zlib.gzipSync(chunk).length, note: 'carries its own copy of three; see bundle-sizes.mjs for the size without it' };
res.pageMessages = errors;
await browser.close(); server.close();
fs.writeFileSync(`${HERE}/out-gltf-usdz-feasibility.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 2));
