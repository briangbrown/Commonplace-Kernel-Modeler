// Makes the test models anew from fixed seeds, and reads them for the other scripts. The models go to the folder MODELS.
// Run: PLUMBLINE=<the application, with its node_modules> MODELS=<folder> node models.mjs [house|building|sessions|shapes|mixed ...]
// Give both folders as absolute paths. House takes some 5 minutes and Building some 20.
// Every run makes the same bytes, but for the kernel's random names of edits in shapes and mixed, which move a size by a few bytes.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const APP = process.env.PLUMBLINE, DIR = process.env.MODELS, HERE = fileURLToPath(import.meta.url);
const KERNEL = `${APP}/node_modules/@commonplace-technologies/kernel/index.js`;
const IN = 0.0254;
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
let started;
/** The kernel, started once. */
export const kernel = (writer) => (started ??= (async () => { const K = await import(KERNEL); await K.loadKernel(writer ? { writer } : {}); return K; })());

// ---------------------------------------------------------------------------------------------------------- House and Building
const must = (r, what) => { if (!r.ok) throw Error(`${what}: ${JSON.stringify(r.error)}`); return r; };
const quiet = async (act) => { try { const r = await act(); return r.ok ? r : null; } catch { return null; } };
const rect = (x, y, w, d, z = 0) => [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]];
const box = (K, m, corners, height) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners }, height });
const PARTS = {
    async box(K, m, r, x, y) { must(await box(K, m, rect(x, y, r.size(12, 90), r.size(12, 90)), r.size(6, 100)), 'box'); },
    async wall(K, m, r, x, y) {
        const long = r.size(120, 190), thick = r.pick([4.5, 5.5, 7.25]) * IN, high = r.size(96, 110), ids = () => K.query(m).faceIds();
        must(await box(K, m, rect(x, y, long, thick), high), 'wall');
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
            const w = r.size(20, 32), h = r.size(36, 60), a = x + (i + 0.5) * (long / n) - w / 2, z = r.size(12, 30), had = new Set(ids());
            if (!(await quiet(() => K.draw.rectangle(m, { corners: [[a, y, z], [a + w, y, z], [a + w, y, z + h], [a, y, z + h]] })))) continue;
            const inner = ids().filter((id) => !had.has(id)).find((id) => Math.abs(K.query(m).face(id).area - w * h) < 1e-6);
            if (inner) await quiet(() => K.offset(m, { mode: 'push', faceIds: [inner], distance: -thick }));
        }
    },
    async column(K, m, r, x, y) {
        const had = new Set(K.query(m).faceIds()), radius = r.size(4, 14);
        must(await K.draw.circle(m, { center: [x + radius, y + radius, 0], radius, normal: [0, 0, 1] }), 'circle');
        must(await K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds().find((id) => !had.has(id))], distance: r.size(90, 120) }), 'column');
    },
    async slab(K, m, r, x, y) {
        const had = new Set(K.query(m).faceIds()), w = r.size(60, 150), d = r.size(40, 90), b = r.size(10, 24);
        must(await K.draw.line(m, { points: [[x, y + d, 0], [x, y, 0], [x + w, y, 0], [x + w, y + d, 0]] }), 'sides');
        must(await K.draw.arcTwoPoint(m, { start: [x + w, y + d, 0], end: [x, y + d, 0], bulge: [x + w / 2, y + d + b, 0] }), 'arc');
        must(await K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds().find((id) => !had.has(id))], distance: r.size(4, 10) }), 'slab');
    },
    async gable(K, m, r, x, y) {
        const w = r.size(90, 180), d = r.size(80, 140), h = r.size(80, 110), q = () => K.query(m);
        must(await box(K, m, rect(x, y, w, d), h), 'gable');
        const had = new Set(q().edgeIds());
        if (!(await quiet(() => K.draw.line(m, { points: [[x, y + d / 2, h], [x + w, y + d / 2, h]] })))) return;
        const middle = (id) => Math.abs(q().position(id)[1] - y - d / 2) < 1e-9;
        const ridge = q().edgeIds().filter((id) => !had.has(id)).find((id) => middle(q().edge(id).start) && middle(q().edge(id).end));
        const { Matrix4 } = await import(KERNEL.replace('index.js', 'math.js'));
        if (ridge) await quiet(() => K.transformEntities(m, { entityIds: [ridge], matrix: new Matrix4().makeTranslation(0, 0, r.size(30, 70)) }, { bend: 'fold' }));
    },
    async split(K, m, r, x, y) {
        const w = r.size(40, 90), d = r.size(40, 90), h = r.size(20, 40);
        must(await box(K, m, rect(x, y, w, d), h), 'split');
        await quiet(() => K.draw.rectangle(m, { corners: rect(x + w * 0.2, y + d * 0.2, w * 0.5, d * 0.5, h) }));
        if (r() < 0.5) await quiet(() => K.draw.line(m, { points: [[x, y, h], [x - 0.5, y - 0.4, h + 0.3]] }));
    },
};
const ORDER = ['box', 'box', 'box', 'box', 'wall', 'wall', 'wall', 'column', 'column', 'slab', 'gable', 'split', 'split'];
const PAINT = ['#b5523b', '#d9c8a9', '#5b7a5a', '#8c8c8c', '#3c5a7d'];
/** Definitions `from` to `to` of a model, each different: boxes, walls with windows, columns, slabs, gables, a third of them turned. */
async function definitions(dir, seed, from, to, faces, first) {
    const K = await kernel(`s${(seed * 7919 + from).toString(36).padStart(7, '0')}`), { Matrix4 } = await import(KERNEL.replace('index.js', 'math.js'));
    for (let n = from; n < to; n++) {
        const any = random(seed * 100003 + n), r = Object.assign(() => any(), { size: (a, b) => Math.round((a + any() * (b - a)) * 2) / 2 * IN, pick: (list) => list[Math.floor(any() * list.length)] });
        const want = n === 0 && first ? first : Math.round(faces * (0.4 + 1.2 * any())), m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 1 }) });
        for (let i = 0; K.query(m).faceIds().length < want; i++) await PARTS[r.pick(ORDER)](K, m, r, (i % 16) * 6, Math.floor(i / 16) * 6);
        if (r() < 0.35) { const a = r() * 6.28; must(await K.move(m, { matrix: new Matrix4().set(Math.cos(a), -Math.sin(a), 0, r() * 50, Math.sin(a), Math.cos(a), 0, r() * 50, 0, 0, 1, 0, 0, 0, 0, 1) }), 'move'); }
        const { formatVersion, mesh } = K.saveModel(m), paint = {};
        for (const id of K.query(m).faceIds()) if (r() < 0.25) paint[id] = { paint: r.pick(PAINT) };
        const names = new Map(), name = () => [8, 4, 4, 4, 12].map((k) => Array.from({ length: k }, () => Math.floor(r() * 16).toString(16)).join('')).join('-'); // the kernel names each edit at random
        const text = JSON.stringify({ kernelFormat: formatVersion, mesh, faces: paint, edges: {} }).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (old) => { if (!names.has(old)) names.set(old, name()); return names.get(old); });
        fs.writeFileSync(`${dir}/defs/${String(n).padStart(4, '0')}.json`, text);
    }
}
const WORDS = ['Window', 'Door', 'Column', 'Stair', 'Table', 'Chair', 'Beam', 'Panel', 'Sink', 'Rail', 'Shelf', 'Lamp'];
/** The document record (D010) for the definitions in a folder, with ids of 20 random characters. */
function record(dir, seed, instanceCount, notes) {
    const r = random(seed), A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', id = () => Array.from({ length: 20 }, () => A[Math.floor(r() * A.length)]).join(''), pick = (list) => list[Math.floor(r() * list.length)];
    const root = id(), tags = Array.from({ length: 12 }, (_, i) => ({ id: id(), type: 'tag', name: `Tag ${i + 1}`, attributes: {}, data: { visible: r() < 0.9, color: '#8c8c8c' } }));
    const materials = Array.from({ length: 40 }, (_, i) => ({ id: id(), type: 'material', name: `Material ${i + 1}`, attributes: {}, data: { color: pick(['#b5523b', '#d9c8a9', '#5b7a5a']), roughness: 0.5 } }));
    const defs = {}, order = [], instances = {};
    fs.readdirSync(`${dir}/defs`).sort().forEach((file, n) => {
        const key = n === 1 ? root : id();
        defs[key] = { id: key, kind: n === 1 ? 'root' : pick(['component', 'component', 'group']), version: id(), attributes: {} };
        if (defs[key].kind === 'component') defs[key].name = `${pick(WORDS)} ${n}`;
        order.push({ id: key, file, version: defs[key].version });
    });
    const keys = order.map((o) => o.id).filter((k) => k !== root);
    for (let i = 0; i < instanceCount; i++) {
        const key = id(), a = r() < 0.6 ? 0 : r() < 0.5 ? Math.PI / 2 : r() * 6.28, c = Math.cos(a), s = Math.sin(a), round = () => Math.round(r() * 2000) / 2 * IN, at = a && a !== Math.PI / 2 ? () => r() * 60 : round;
        instances[key] = { id: key, parent: root, definition: i < keys.length ? keys[i] : pick(keys), matrix: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, at(), at(), at() / 4, 1], attributes: r() < 0.5 ? { tag: pick(tags).id } : {} };
        if (r() < 0.2) instances[key].name = `${pick(WORDS)} ${i}`;
    }
    const objects = Object.fromEntries([...tags, ...materials].map((o) => [o.id, o]));
    for (let i = 0; i < notes; i++) { const key = id(); objects[key] = { id: key, type: 'annotation', parent: root, anchors: [{ ref: { definition: pick(keys), kind: 'vertex', id: 's0abc_a1f' }, point: [r() * 50, r() * 50, r() * 9] }, { point: [r() * 50, r() * 50, r() * 9] }], attributes: {}, data: { text: `${pick(WORDS)}, see detail ${i}`, kind: 'dimension' } }; }
    const document = { id: id(), name: path.basename(dir), settings: { 'units.length': 'ftin', 'units.precision': 16 }, root, definitions: defs, instances, objects, version: { id: id(), parents: [id()], time: 1798840000000 }, ext: {} };
    fs.writeFileSync(`${dir}/document.json`, JSON.stringify(document)); fs.writeFileSync(`${dir}/order.json`, JSON.stringify(order));
}
const BATCHES = { house: [[1, 0, 200, 88, 2400]], building: [[2, 0, 340, 98, 2400], [2, 340, 700, 98, 0], [2, 700, 1000, 98, 0]] };
const RECORDS = { house: [1, 2000, 200], building: [2, 20000, 1000] };
async function model(name) {
    const dir = `${DIR}/${name}`;
    fs.mkdirSync(`${dir}/defs`, { recursive: true });
    await Promise.all(BATCHES[name].map((b) => new Promise((ok, no) => execFile(process.execPath, [HERE, 'batch', dir, ...b.map(String)], (e) => (e ? no(e) : ok())))));
    record(dir, ...RECORDS[name]);
}

// ------------------------------------------------------------------------------------------- the same two, edited over many sessions
const NAME = 'abcdefghijklmnopqrstuvwxy', REST = '0123456789abcdefghijklmnopqrstuvwxyz';
const ENTITY = /^s[0-9a-z]{7}_[0-9a-z]+$/, RECORD = /^[0-9A-Za-z]{20}$/;
/** Gives every id that fits `form` one of `count` sessions' names and a count, in runs as sessions would leave them. */
function sessions(r, count, longest, form, joint) {
    const name = () => NAME[Math.floor(r() * 25)] + Array.from({ length: 11 }, () => REST[Math.floor(r() * 36)]).join('');
    const all = Array.from({ length: count }, () => [name(), Math.floor(r() * 50000)]), now = new Map();
    let run = 0, one;
    const change = (text) => {
        if (!form.test(text)) return text;
        let to = now.get(text);
        if (!to) { if (--run < 0) { run = Math.floor(r() * longest); one = all[Math.floor(r() * count)]; } one[1] += 1 + Math.floor(r() * 3); now.set(text, to = one[0] + joint + one[1].toString(36)); }
        return to;
    };
    const walk = (v) => (typeof v === 'string' ? change(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [change(k), walk(x)])) : v);
    return walk;
}
function rename(name) {
    const from = `${DIR}/${name}`, to = `${from}-sessions`, r = random(77), walk = sessions(r, 40, 200, RECORD, '-'), id = json(`${from}/document.json`).id;
    fs.mkdirSync(`${to}/defs`, { recursive: true });
    fs.writeFileSync(`${to}/document.json`, JSON.stringify({ ...walk(json(`${from}/document.json`)), id })); fs.writeFileSync(`${to}/order.json`, JSON.stringify(walk(json(`${from}/order.json`))));
    for (const file of fs.readdirSync(`${from}/defs`).sort()) { const d = json(`${from}/defs/${file}`); fs.writeFileSync(`${to}/defs/${file}`, JSON.stringify(sessions(r, d.mesh.faces.length > 1000 ? 20 : 5, 60, ENTITY, '_')(d))); }
}

// ------------------------------------------------------------------------------------------------------------ shapes that curve
const SHAPES = {
    async 'spline slab'(K, m) { must(await K.draw.line(m, { points: [[0, 3, 0], [0, 0, 0], [6, 0, 0], [6, 3, 0]] }), 'line'); must(await K.draw.curve(m, { controls: [[6, 3, 0], [4, 5, 0], [2, 1, 0], [0, 3, 0]] }), 'curve'); must(await K.offset(m, { mode: 'push', faceIds: K.query(m).faceIds(), distance: 0.3 }), 'push'); },
    async 'loose spline'(K, m) { must(await K.draw.curve(m, { controls: [[0, 0, 0], [1, 2, 0], [3, 2, 1], [4, 0, 1]] }), 'curve'); },
    async 'loose circle'(K, m) { must(await K.draw.circle(m, { center: [3, 2, 1], radius: 1.25, normal: [0.6, 0, 0.8] }), 'circle'); },
    async skin(K, m) { const a = must(await K.draw.curve(m, { controls: [[6, 10, 0], [7, 10, 1], [8, 10, 1], [9, 10, 0]] }), 'a'), b = must(await K.draw.curve(m, { controls: [[6, 12, 0], [7, 12, 1], [8, 12, 1], [9, 12, 0]] }), 'b'); must(await K.skin(m, { firstRailEdgeId: a.created.halfEdges[0], secondRailEdgeId: b.created.halfEdges[0] }), 'skin'); },
    async pipe(K, m) { const ring = must(await K.draw.circle(m, { center: [0, 10, 0], radius: 0.2, normal: [1, 0, 0] }), 'ring'), rail = must(await K.draw.line(m, { points: [[0, 10, 0], [3, 10, 0], [3, 13, 0]] }), 'rail'); must(await K.sweep(m, { profileFaceId: ring.created.faces[0], pathEdgeIds: rail.value.halfEdgeIds }), 'sweep'); },
    async dome(K, m) { const a = must(await K.draw.arcCenterRadius(m, { center: [0, 0, 0], start: [3, 0, 0], sweepDegrees: 90, normal: [0, -1, 0] }), 'arc'); must(await K.revolve(m, { profile: { kind: 'wire', edgeIds: a.created.halfEdges.slice(0, 1) }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }), 'revolve'); },
    async cone(K, m) { const a = must(await K.draw.line(m, { points: [[2, 0, 0], [0.5, 0, 3]] }), 'side'); must(await K.revolve(m, { profile: { kind: 'wire', edgeIds: a.created.halfEdges.slice(0, 1) }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 }), 'revolve'); },
    async tube(K, m) { for (const radius of [1, 0.8]) must(await K.draw.circle(m, { center: [0.3, 0.1, 0], radius, normal: [0, 0, 1] }), 'ring'); const ring = K.query(m).faceIds().sort((a, b) => K.query(m).face(a).area - K.query(m).face(b).area)[0]; must(await K.offset(m, { mode: 'push', faceIds: [ring], distance: 2 }), 'push'); },
    async 'cylinder through cylinder'(K, m) { await cylinder(K, m, [0, 0, -3], [0, 0, 1], 1, 6); const other = new K.Model(); await cylinder(K, other, [-3, 0.1, 0.2], [1, 0, 0], 0.6, 6); must(await K.unite(m, { other }), 'unite'); },
    async 'cylinder cut by a cylinder'(K, m) { await cylinder(K, m, [2, 1, 0], [0, 0, 1], 1, 4); const other = new K.Model(); await cylinder(K, other, [-1, 1.2, 2], [0.96, 0, 0.28], 0.5, 6); must(await K.subtract(m, { other }), 'subtract'); },
};
async function cylinder(K, m, center, normal, radius, length) { const face = must(await K.draw.circle(m, { center, radius, normal }), 'circle').created.faces[0]; must(await K.offset(m, { mode: 'push', faceIds: [face], distance: length }), 'push'); }
const content = (K, m, faces = {}) => { const { formatVersion, mesh } = JSON.parse(JSON.stringify(K.saveModel(m))); return { kernelFormat: formatVersion, mesh, faces, edges: {} }; };
/** A document that places each of the given contents once. */
function place(name, contents, more = {}) {
    const labels = Object.keys(contents), definitions = { 'aaaaaaaaaaaa-0': { id: 'aaaaaaaaaaaa-0', kind: 'root', version: labels[0], attributes: {} } }, instances = {};
    labels.slice(1).forEach((label, i) => {
        const id = `aaaaaaaaaaaa-${(i + 1).toString(36)}`, at = `aaaaaaaaaaaa-i${i.toString(36)}`;
        definitions[id] = { id, kind: 'component', name: `Part ${i + 1}`, version: label, attributes: {} };
        instances[at] = { id: at, parent: 'aaaaaaaaaaaa-0', definition: id, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i * 8, 0, 0, 1], attributes: {} };
    });
    return { name, document: { id: sha256(name).slice(0, 20), name, settings: { 'units.length': 'ftin', 'units.precision': 16 }, root: 'aaaaaaaaaaaa-0', definitions, instances, objects: {}, version: { id: 'aaaaaaaaaaaa-v', parents: [], time: 0 }, ext: {} }, contents, assets: {}, ...more };
}
async function shapes() {
    const K = await kernel('aaaaaaaaaaaa'), contents = { 'aaaaaaaaaaaa-c0': content(K, new K.Model()) };
    let n = 1;
    for (const make of Object.values(SHAPES)) { const m = new K.Model(); await make(K, m); contents[`aaaaaaaaaaaa-c${(n++).toString(36)}`] = content(K, m); }
    store(place('shapes', contents));
}

// ------------------------------------------------------------------------- one document with everything that a file must keep as it is
const NAMES = ['窓 2', 'Дверь', 'باب', 'दरवाज़ा', 'ประตู', '🏠 Haus', 'e\u0301tage', 'étage', ' ', '', 'a"b\\c/d', '\u0000\u001f\u007f', '\u2028\u2029', '\ufeffBOM', 'constructor', 'toString', '12', '-0', 'Wall-1', 'x_0', 'x_01', 'x_A', `${'long '.repeat(60)}-1z`, 'null'];
const ODD = { none: null, yes: true, no: false, minus: -0, small: 5e-324, large: 1.7976931348623157e308, third: 1 / 3, half: 0.5, single: Math.fround(0.1), whole: 9007199254740991, below: -9007199254740991, beyond: 9007199254740992, far: 1e21, empty: {}, nothing: [], lists: [[], [[]], [[], []]], uneven: [[1], [1, 2], []], mixed: [1, 'a', null, { b: [] }, [2]], maps: [{}, {}, { a: {} }, {}], deep: [[[[[[[[1]]]]]]]], keyed: { b: { 1: 'x' }, a: { 2: 'y', 1: 'z' } }, '': 'no name', 'é': 1, 'zz': 2, 10: 'ten', 9: 'nine' };
function picture(size, seed) {
    const r = random(seed), rows = Buffer.alloc(size * (size * 3 + 1)), part = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
    for (let y = 0; y < size; y++) for (let x = 0; x < size * 3; x++) rows[y * (size * 3 + 1) + 1 + x] = 90 + 60 * Math.sin(x / 40) + 50 * Math.cos(y / 25) + r() * 8;
    const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}
async function mixed() {
    const K = await kernel('aaaaaaaaaaaa'), contents = {}, id = (n) => `aaaaaaaaaaaa-m${n.toString(36)}`;
    for (const [i, name] of ['tube', 'cone', 'loose spline', 'skin', 'loose circle'].entries()) { const m = new K.Model(); await SHAPES[name](K, m); contents[id(100 + i)] = content(K, m, Object.fromEntries(K.query(m).faceIds().map((f, n) => [f, n % 2 ? { paint: '#b5523b' } : { 'acme:finish': ODD, paint: null }]))); }
    const first = contents[id(100)]; // what a later kernel might add: a table, a member of some records, and things that are no table
    first.mesh.seams = [{ id: 'kq3v9x0a7m2c_s1', between: [first.mesh.faces[0].id, 'gone_0'], turn: -0 }, { id: 'kq3v9x0a7m2c_s2', between: [], turn: 0.25 }];
    first.mesh.faces.forEach((f, i) => { if (i % 2) f.crease = { depth: i / 3, along: [f.id] }; });
    first.mesh.grid = ODD; first.mesh.version = 7; first.notes = NAMES; first.edges = { [first.mesh.halfEdges[0].id]: {} };
    const pictures = [picture(300, 5), Buffer.from('a second asset, which is plain text, text, text, text, text'), Buffer.alloc(0)], assets = Object.fromEntries(pictures.map((b) => [sha256(b), b]));
    const definitions = { [id(0)]: { id: id(0), kind: 'root', version: id(100), attributes: {} } }, instances = {}, objects = {};
    for (let i = 1; i < 12; i++) definitions[id(i)] = { id: id(i), kind: i % 3 ? 'component' : 'group', ...(i % 3 ? { name: NAMES[i % NAMES.length] || 'unnamed' } : {}), version: id(100 + (i % 5)), attributes: i % 2 ? {} : { 'acme:price': ODD }, ...(i % 4 ? {} : { ext: { acme: ODD } }) };
    for (let i = 1; i < 60; i++) { const a = i * 0.37, c = Math.cos(a), s = Math.sin(a), to = i < 12 ? i : 1 + (i * 7) % 11; instances[id(200 + i)] = { id: id(200 + i), parent: id(i < 12 ? i - 1 : (i * 7) % 11), definition: id(to), matrix: i % 5 ? [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, i, -0, 0, 1] : [-2, 0, 0, 0, 0.5, 1, 0, 0, 0, 0, 1, 0, i / 3, 0, 0, 1], attributes: {}, ...(i % 3 ? {} : { name: NAMES[i % NAMES.length] }) }; }
    NAMES.forEach((name, i) => { objects[id(300 + i)] = { id: id(300 + i), type: ['tag', 'acme:thing', 'annotation'][i % 3], name, attributes: { 'acme:note': name, [`acme:${i}`]: i }, data: i % 3 === 1 ? ODD : { text: name, picture: Object.keys(assets)[(i >> 1) % 3] }, ...(i % 3 === 2 ? { parent: id(0), anchors: [{ point: [i, -0, 0.1] }, { ref: { definition: id(1), kind: 'face', id: first.mesh.faces[0].id, path: [id(201)] }, point: [0, 0, 0] }] } : {}) }; });
    const document = { id: 'Zk3v9x0a7m2cQ81tRb5w', name: NAMES.join(' '), settings: { 'units.length': 'mm', 'units.precision': 1, 'acme:setting': ODD }, root: id(0), definitions, instances, objects, version: { id: id(400), parents: [id(398), id(399)], ancestors: [id(390), id(391)], time: 1798840000000, author: 'Ann 😀' }, ext: { acme: ODD, plumbline: { marks: [] } } };
    store({ name: 'mixed', document, contents, assets, thumbnail: picture(160, 9), others: [{ path: 'notes/from-a-later-release.json', role: 'acme:notes', type: 'application/json', data: Buffer.from('{"a": 1}') }], ext: { acme: { seen: true } } });
}

// --------------------------------------------------------------------------------------------------------------- reading the models
const packBytes = (k, v) => (v?.type === 'Buffer' ? `base64:${Buffer.from(v.data).toString('base64')}` : Object.is(v, -0) ? '-0:' : v);
const unpackBytes = (k, v) => (v === '-0:' ? -0 : typeof v === 'string' && v.startsWith('base64:') ? Buffer.from(v.slice(7), 'base64') : v);
const store = (model) => fs.writeFileSync(`${DIR}/${model.name}.json`, JSON.stringify(model, packBytes));
/** A model: { name, document, contents: { version label: record }, assets: { SHA-256: bytes }, thumbnail?, others?, ext? }. */
export function load(name) {
    if (fs.existsSync(`${DIR}/${name}.json`)) return JSON.parse(fs.readFileSync(`${DIR}/${name}.json`, 'utf8'), unpackBytes);
    const dir = `${DIR}/${name}`, contents = {};
    for (const o of json(`${dir}/order.json`)) contents[o.version] = json(`${dir}/defs/${o.file}`);
    return { name, document: json(`${dir}/document.json`), contents, assets: {}, thumbnail: picture(160, 9) };
}
/** The saved models and fixtures of the application, moved to the document record of D010. */
export async function saved() {
    const K = await kernel(), list = [];
    for (const dir of ['tests/models', 'tests/fixtures/v1', 'tests/fixtures']) for (const file of fs.readdirSync(`${APP}/${dir}`).filter((f) => f.endsWith('.json')).sort()) {
        const bytes = fs.readFileSync(`${APP}/${dir}/${file}`), old = JSON.parse(bytes);
        if (old.app !== 'plumbline') continue;
        const hash = sha256(bytes), contents = {}, definitions = {}, instances = {};
        for (const [n, part] of [{ ...old.root, id: 'root' }, ...old.defs].entries()) {
            const loaded = K.loadModel(part.mesh, { tolerances: 'keep' });
            if (!loaded.ok) throw Error(`${file}: ${loaded.error.message}`);
            const has = new Set(K.query(loaded.model).faceIds()), version = `v${hash.slice(0, 11)}-${n.toString(36)}`;
            contents[version] = content(K, loaded.model, Object.fromEntries(part.colors.filter(([id]) => has.has(id)).map(([id, paint]) => [id, { paint }])));
            definitions[part.id] = { id: part.id, kind: n ? 'component' : 'root', ...(n ? { name: part.name } : {}), version, attributes: {} };
        }
        for (const i of old.insts) instances[i.id] = { id: i.id, parent: 'root', definition: i.defId, matrix: i.matrix, attributes: {} };
        list.push({ name: `${dir.slice(6)}/${file}`, source: old, document: { id: hash.slice(0, 20), name: '', settings: { 'units.length': old.units, 'units.precision': 16 }, root: 'root', definitions, instances, objects: {}, version: { id: `v${hash.slice(0, 11)}-v`, parents: [], time: 0 }, ext: {} }, contents, assets: {} });
    }
    return list;
}

if (process.argv[1] === HERE) {
    const [what, ...rest] = process.argv.slice(2);
    if (what === 'batch') await definitions(rest[0], ...rest.slice(1).map(Number));
    else {
        const wanted = what ? [what, ...rest] : ['house', 'building', 'sessions', 'shapes', 'mixed'];
        fs.mkdirSync(DIR, { recursive: true });
        for (const name of wanted) { if (name === 'sessions') { rename('house'); rename('building'); } else if (name === 'shapes') await shapes(); else if (name === 'mixed') await mixed(); else await model(name); console.log(name, 'made'); }
    }
}
