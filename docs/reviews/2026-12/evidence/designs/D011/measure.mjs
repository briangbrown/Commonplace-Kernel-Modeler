// D011 measure B: what reading and writing an archive costs at the reference models.
// Run: node --expose-gc measure.mjs <defs> <boxesPerDef> <instances> <label>
// Writes <label>.plumbline beside this script and prints one JSON line of results.
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
const [, , DEFS = '50', BOXES = '67', INSTS = '2000', LABEL = 'house'] = process.argv;
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const now = () => performance.now();
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });

async function boxes(n) {
    const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
    for (let i = 0; i < n; i++) {
        const x = (i % 20) * 2, y = Math.floor(i / 20) * 2;
        must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 + (i % 7) * 0.1 }), 'box');
    }
    return m;
}
// Canonical JSON: keys sorted by code unit, arrays in order, no whitespace, numbers as the language writes them.
const sortKeys = (x) => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x;
const canonical = (v) => enc.encode(JSON.stringify(sortKeys(v)));
const hex = (buf) => Buffer.from(buf).toString('hex');
const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
async function pipe(bytes, stream) {
    const w = stream.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
const deflate = (b) => pipe(b, new CompressionStream('deflate-raw'));
const inflate = (b) => pipe(b, new DecompressionStream('deflate-raw'));
// CRC-32 in plain JavaScript, as a page would have to compute it.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// The limits walk: depth, node count, finite numbers in range, string length. Iterative, so depth cannot exhaust the stack.
function walk(root, lim) {
    let nodes = 0, maxDepth = 0; const stack = [[root, 1]];
    while (stack.length) {
        const [x, d] = stack.pop(); nodes++;
        if (d > maxDepth) maxDepth = d;
        if (d > lim.depth || nodes > lim.nodes) return { ok: false, why: 'limit' };
        if (typeof x === 'number') { if (!Number.isFinite(x) || Math.abs(x) > lim.magnitude) return { ok: false, why: 'number' }; }
        else if (typeof x === 'string') { if (x.length > lim.string) return { ok: false, why: 'string' }; }
        else if (Array.isArray(x)) for (let i = 0; i < x.length; i++) stack.push([x[i], d + 1]);
        else if (x && typeof x === 'object') for (const k in x) stack.push([x[k], d + 1]);
    }
    return { ok: true, nodes, maxDepth };
}
const LIM = { depth: 32, nodes: 5e7, magnitude: 1e9, string: 4096 };
// A small ZIP writer and reader: stored or deflated entries, no encryption, no ZIP64.
function zipWrite(entries) {
    const parts = [], central = []; let offset = 0;
    for (const e of entries) {
        const name = enc.encode(e.path), h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, e.method, true);
        h.setUint32(14, e.crc, true); h.setUint32(18, e.data.length, true); h.setUint32(22, e.size, true); h.setUint16(26, name.length, true);
        parts.push(new Uint8Array(h.buffer), name, e.data);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, e.method, true);
        c.setUint32(16, e.crc, true); c.setUint32(20, e.data.length, true); c.setUint32(24, e.size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
        central.push(new Uint8Array(c.buffer), name);
        offset += 30 + name.length + e.data.length;
    }
    const csize = central.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return Buffer.concat([...parts, ...central, new Uint8Array(end.buffer)]);
}
function zipList(buf) {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); let p = buf.length - 22;
    while (v.getUint32(p, true) !== 0x06054b50) p--;
    const n = v.getUint16(p + 10, true); let c = v.getUint32(p + 16, true); const list = [];
    for (let i = 0; i < n; i++) {
        const method = v.getUint16(c + 10, true), csz = v.getUint32(c + 20, true), size = v.getUint32(c + 24, true), nl = v.getUint16(c + 28, true), xl = v.getUint16(c + 30, true), cl = v.getUint16(c + 32, true), off = v.getUint32(c + 42, true);
        const path = dec.decode(buf.subarray(c + 46, c + 46 + nl));
        const lnl = v.getUint16(off + 26, true), lxl = v.getUint16(off + 28, true), start = off + 30 + lnl + lxl;
        list.push({ path, method, size, crc: v.getUint32(c + 16, true), data: buf.subarray(start, start + csz) });
        c += 46 + nl + xl + cl;
    }
    return list;
}
const ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789';
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ALPHA[b & 31]).join('');
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const sum = (a) => a.reduce((x, y) => x + y, 0);
const R = { label: LABEL, definitions: +DEFS, boxesPerDefinition: +BOXES, instances: +INSTS };

// ---- Build one definition, then stand it in for all of them.
let t = now();
const seed = await boxes(+BOXES);
R.buildSeedMs = Math.round(now() - t);
R.facesPerDefinition = K.query(seed).counts().faceCount;
R.faces = R.facesPerDefinition * +DEFS;
const seedSave = K.saveModel(seed);
const models = [];
for (let i = 0; i < +DEFS; i++) models.push(must(K.loadModel({ format: seedSave.format, formatVersion: seedSave.formatVersion, mesh: JSON.parse(JSON.stringify(seedSave.mesh)) }, { tolerances: 'keep' }), 'load').model);

// ---- Write: saveModel, canonical bytes, hash, CRC, deflate, per definition; then the archive.
const W = { save: [], canonical: [], plainStringify: [], hash: [], crc: [], deflate: [] };
const entries = [], manifestEntries = [], defRecords = {};
let rawBytes = 0, packedBytes = 0;
const tw0 = now();
for (const model of models) {
    const defId = id(), ver = id();
    t = now(); const saved = K.saveModel(model); W.save.push(now() - t);
    const entry = { kernelFormat: saved.formatVersion, mesh: saved.mesh, faces: {}, edges: {} };
    t = now(); JSON.stringify(entry); W.plainStringify.push(now() - t);
    t = now(); const bytes = canonical(entry); W.canonical.push(now() - t);
    t = now(); const digest = await sha256(bytes); W.hash.push(now() - t);
    t = now(); const crc = crc32(bytes); W.crc.push(now() - t);
    t = now(); const packed = await deflate(bytes); W.deflate.push(now() - t);
    rawBytes += bytes.length; packedBytes += packed.length;
    const path = `definitions/${defId}/${ver}.json`;
    entries.push({ path, method: 8, crc, size: bytes.length, data: packed });
    manifestEntries.push({ path, role: 'definition', definition: defId, version: ver, bytes: bytes.length, sha256: digest });
    defRecords[defId] = { kind: 'component', name: 'Part ' + defId.slice(0, 4), version: ver, attributes: {} };
}
const rootId = Object.keys(defRecords)[0]; defRecords[rootId] = { kind: 'root', version: defRecords[rootId].version, attributes: {} };
const defIds = Object.keys(defRecords), instances = {};
for (let i = 0; i < +INSTS; i++) instances[id()] = { parent: rootId, definition: defIds[1 + (i % Math.max(1, defIds.length - 1))] ?? rootId, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i * 1.25, (i % 97) * 0.75, (i % 13) * 3.2, 1], attributes: {} };
const documentRecord = { id: id(), name: 'Reference model', settings: { 'units.length': 'm', 'units.precision': 3 }, root: rootId, definitions: defRecords, instances, objects: {}, version: { id: id(), parents: [], time: 0 }, ext: {} };
t = now();
const docBytes = canonical(documentRecord), docPacked = await deflate(docBytes);
R.documentRecord = { bytes: docBytes.length, packed: docPacked.length, encodeMs: +(now() - t).toFixed(1) };
manifestEntries.unshift({ path: 'document.json', role: 'document', bytes: docBytes.length, sha256: await sha256(docBytes) });
const manifest = canonical({ format: 'plumbline', schema: 2, requires: { schema: 2, kernel: '0.2.0' }, kernelFormat: seedSave.formatVersion, generator: { product: 'plumbline', release: '0.0.0', commit: 'x', kernel: '0.2.0' }, entries: manifestEntries });
const mime = enc.encode('application/vnd.plumbline+zip');
t = now();
const archive = zipWrite([
    { path: 'mimetype', method: 0, crc: crc32(mime), size: mime.length, data: mime },
    { path: 'manifest.json', method: 8, crc: crc32(manifest), size: manifest.length, data: await deflate(manifest) },
    { path: 'document.json', method: 8, crc: crc32(docBytes), size: docBytes.length, data: docPacked },
    ...entries,
]);
R.zipAssembleMs = +(now() - t).toFixed(1);
R.writeTotalMs = Math.round(now() - tw0);
fs.writeFileSync(new URL(`./${LABEL}.plumbline`, import.meta.url), archive);
R.write = Object.fromEntries(Object.entries(W).map(([k, a]) => [k, { perDefinitionMedianMs: +med(a).toFixed(2), totalMs: Math.round(sum(a)) }]));
R.definitionBytes = { raw: rawBytes, packed: packedBytes, ratio: +(packedBytes / rawBytes).toFixed(3), rawPerFace: Math.round(rawBytes / R.faces) };
R.archiveBytes = archive.length;
R.manifestBytes = manifest.length;
R.signatureAtStart = dec.decode(archive.subarray(30, 38)) + ' / ' + dec.decode(archive.subarray(38, 38 + mime.length));

// ---- Read: container, inflate, CRC, hash, parse, limits walk, kernel load, validate; models released as we go would hide memory, so keep them.
models.length = 0; globalThis.gc?.();
const heap0 = process.memoryUsage().heapUsed;
const Rd = { inflate: [], crc: [], hash: [], parse: [], walk: [], load: [], validate: [] };
const tr0 = now();
t = now(); const list = zipList(archive); R.zipListMs = +(now() - t).toFixed(2);
const man = JSON.parse(dec.decode(await inflate(list.find((e) => e.path === 'manifest.json').data)));
const byPath = new Map(list.map((e) => [e.path, e]));
let problems = 0, maxDepth = 0, loaded = [];
for (const me of man.entries) {
    const e = byPath.get(me.path);
    t = now(); const bytes = await inflate(e.data); Rd.inflate.push(now() - t);
    t = now(); if (crc32(bytes) !== e.crc) throw new Error('crc'); Rd.crc.push(now() - t);
    t = now(); if (await sha256(bytes) !== me.sha256) throw new Error('hash'); Rd.hash.push(now() - t);
    t = now(); const value = JSON.parse(dec.decode(bytes)); Rd.parse.push(now() - t);
    t = now(); const w = walk(value, LIM); Rd.walk.push(now() - t); if (!w.ok) throw new Error('walk ' + w.why); if (w.maxDepth > maxDepth) maxDepth = w.maxDepth;
    if (me.role !== 'definition') continue;
    t = now(); const r = must(K.loadModel({ format: 'commonplace-kernel-mesh', formatVersion: value.kernelFormat, mesh: value.mesh }, { tolerances: 'keep' }), 'load'); Rd.load.push(now() - t);
    t = now(); problems += K.validate(r.model).problems.length; Rd.validate.push(now() - t);
    loaded.push(r.model);
}
R.readTotalMs = Math.round(now() - tr0);
R.read = Object.fromEntries(Object.entries(Rd).map(([k, a]) => [k, { perEntryMedianMs: +med(a).toFixed(2), totalMs: Math.round(sum(a)) }]));
R.validateProblems = problems; R.maxDepthSeen = maxDepth;
globalThis.gc?.();
R.heapAfterReadMB = Math.round((process.memoryUsage().heapUsed - heap0) / 1e6);
R.rssMB = Math.round(process.memoryUsage().rss / 1e6);
console.log(JSON.stringify(R));
