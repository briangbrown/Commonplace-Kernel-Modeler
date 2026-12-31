// Measure the kernel's save format: size per entity, compression, stringify/parse/load time,
// and a rough binary estimate. Kernel only, no browser. Run: node measure.mjs [maxBoxes]
import zlib from 'node:zlib';
import { K, boxes, cylinders, wallWithWindows, boxWithHole, sampleBuilding, serializeLikeApp, time } from './shapes.mjs';

const MAX = Number(process.argv[2] || 400);
const bytesOf = (s) => Buffer.byteLength(s, 'utf8');

/** Walk a JSON value: how many numbers, strings that are entity ids, other strings, keys. */
function census(v, c = { numbers: 0, idRefs: 0, idChars: 0, otherStrings: 0, otherChars: 0, keys: 0, keyChars: 0, objects: 0, arrays: 0, ids: new Set() }) {
    if (typeof v === 'number') c.numbers++;
    else if (typeof v === 'string') { if (/^[0-9a-z]{8}_[0-9a-z]+$/.test(v)) { c.idRefs++; c.idChars += v.length + 2; c.ids.add(v); } else { c.otherStrings++; c.otherChars += v.length + 2; } }
    else if (Array.isArray(v)) { c.arrays++; for (const x of v) census(x, c); }
    else if (v && typeof v === 'object') { c.objects++; for (const [k, x] of Object.entries(v)) { c.keys++; c.keyChars += k.length + 3; census(x, c); } }
    return c;
}

/**
 * A rough size for a compact binary encoding of the same content (an estimate, not a codec):
 * every number a float64 (positions must round-trip exactly), every id reference a 4-byte index
 * into an id table, the id table itself as one 2-byte tag index and a 4-byte counter per distinct id
 * (ids have to survive, because colors and links are keyed by them), one byte per record for its
 * kind and flags, and other strings as they are.
 */
const binaryEstimate = (c) => c.numbers * 8 + c.idRefs * 4 + c.ids.size * 6 + c.objects * 1 + c.otherChars;

function measure(name, model) {
    const q = K.query(model), n = q.counts();
    const save = time(() => K.saveModel(model), 5);
    const doc = save.out;
    const str = time(() => JSON.stringify(doc), 5);
    const text = str.out, size = bytesOf(text);
    const parse = time(() => JSON.parse(text), 5);
    const load = time(() => K.loadModel(JSON.parse(text), { tolerances: 'keep' }), 3);
    const loadOnly = Math.max(0, load.ms - parse.ms);
    const gz = zlib.gzipSync(text).length;
    const br = zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length;
    const br11 = size < 600_000 ? zlib.brotliCompressSync(text).length : null;
    const sect = Object.fromEntries(Object.entries(doc.mesh).map(([k, v]) => [k, bytesOf(JSON.stringify(v))]));
    const c = census(doc);
    const bin = binaryEstimate(c);
    const he = doc.mesh.halfEdges.length;
    return {
        name, faces: n.faceCount, edges: n.edgeCount, vertices: n.vertexCount, halfEdges: he, carriers: doc.mesh.carriers?.length ?? 0,
        bytes: size, perFace: size / n.faceCount, perEdge: size / n.edgeCount, perVertex: size / n.vertexCount,
        vertexRec: sect.vertices / n.vertexCount, halfEdgeRec: sect.halfEdges / he, faceRec: sect.faces / n.faceCount,
        carrierShare: ((sect.carriers || 0) + (sect.carrierOfFace || 0) + (sect.carrierOfHalfEdge || 0)) / size,
        idShare: c.idChars / size, keyShare: c.keyChars / size, idRefsPerFace: c.idRefs / n.faceCount, numbers: c.numbers,
        gzip: gz, brotli5: br, brotli11: br11, binEst: bin, binGzip: null,
        saveMs: save.ms, stringifyMs: str.ms, parseMs: parse.ms, loadMs: loadOnly, validateOk: load.out.ok,
    };
}

const rows = [];
const add = (r) => { rows.push(r); console.error('measured', r.name); };
const t0 = performance.now();
add(measure('1 box', await boxes(1)));
add(measure('10 boxes', await boxes(10)));
add(measure('100 boxes', await boxes(100)));
if (MAX >= 400) { const tb = performance.now(); const m = await boxes(400); console.error('built 400 boxes in ms', Math.round(performance.now() - tb)); add(measure('400 boxes', m)); }
if (MAX >= 1600) { const tb = performance.now(); const m = await boxes(1600); console.error('built 1600 boxes in ms', Math.round(performance.now() - tb)); add(measure('1600 boxes', m)); }
add(measure('wall, 8 windows', await wallWithWindows(8)));
add(measure('wall, 40 windows', await wallWithWindows(40)));
add(measure('box with round hole', await boxWithHole()));
add(measure('1 cylinder', await cylinders(1)));
add(measure('25 cylinders', await cylinders(25)));
add(measure('100 cylinders', await cylinders(100)));

const sample = await sampleBuilding();
add(measure('sample: walls (root)', sample.root.model));
add(measure('sample: roof', sample.defs[0].model));
add(measure('sample: post', sample.defs[3].model));

const f1 = (x) => x == null ? '-' : x.toFixed(1), f0 = (x) => x == null ? '-' : Math.round(x).toString(), pc = (x) => (x * 100).toFixed(0) + '%';
console.log('| model | faces | edges | vertices | JSON bytes | B/face | B/edge | B/vertex | vertex rec B | half-edge rec B | face rec B | carriers share | ids share | keys share | gzip | brotli q5 | brotli q11 | binary est. | bin/JSON |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.faces} | ${r.edges} | ${r.vertices} | ${r.bytes} | ${f0(r.perFace)} | ${f0(r.perEdge)} | ${f0(r.perVertex)} | ${f0(r.vertexRec)} | ${f0(r.halfEdgeRec)} | ${f0(r.faceRec)} | ${pc(r.carrierShare)} | ${pc(r.idShare)} | ${pc(r.keyShare)} | ${r.gzip} (${pc(r.gzip / r.bytes)}) | ${r.brotli5} (${pc(r.brotli5 / r.bytes)}) | ${r.brotli11 ? r.brotli11 + ' (' + pc(r.brotli11 / r.bytes) + ')' : '-'} | ${r.binEst} | ${pc(r.binEst / r.bytes)} |`);
console.log('\n| model | JSON bytes | saveModel ms | JSON.stringify ms | JSON.parse ms | loadModel ms | stringify MB/s | parse MB/s | load us/face |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.bytes} | ${r.saveMs.toFixed(2)} | ${r.stringifyMs.toFixed(2)} | ${r.parseMs.toFixed(2)} | ${r.loadMs.toFixed(2)} | ${f0(r.bytes / 1e6 / (r.stringifyMs / 1000))} | ${f0(r.bytes / 1e6 / (r.parseMs / 1000))} | ${f0(r.loadMs * 1000 / r.faces)} |`);

// the whole sample document, as the app writes it
const file = serializeLikeApp(sample);
const text = JSON.stringify(file), size = bytesOf(text);
const meshBytes = [file.root, ...file.defs].reduce((s, p) => s + bytesOf(JSON.stringify(p.mesh)), 0);
const colorBytes = [file.root, ...file.defs].reduce((s, p) => s + bytesOf(JSON.stringify(p.colors)), 0);
const instBytes = bytesOf(JSON.stringify(file.insts));
const faces = [sample.root, ...sample.defs].reduce((s, p) => s + K.query(p.model).counts().faceCount, 0);
const placedFaces = K.query(sample.root.model).counts().faceCount + sample.insts.reduce((s, i) => s + K.query(sample.defs.find((d) => d.id === i.defId).model).counts().faceCount, 0);
console.log('\nSample document as serializeDoc writes it:');
console.log(JSON.stringify({ bytes: size, parts: 1 + file.defs.length, insts: file.insts.length, facesStored: faces, facesPlaced: placedFaces, meshBytes, colorBytes, instBytes, wrapper: size - meshBytes - colorBytes - instBytes,
    gzip: zlib.gzipSync(text).length, brotli11: zlib.brotliCompressSync(text).length, bytesPerInstance: instBytes / file.insts.length, bytesPerColor: colorBytes / [file.root, ...file.defs].reduce((s, p) => s + p.colors.length, 0),
    utf16Chars: text.length }, null, 1));
const whole = time(() => JSON.stringify(serializeLikeApp(sample)), 7);
console.log('serialize + stringify the whole sample document, ms (median of 7):', whole.ms.toFixed(2));
console.log('one instance record:', JSON.stringify(file.insts[0]));
console.log('total script ms', Math.round(performance.now() - t0));
