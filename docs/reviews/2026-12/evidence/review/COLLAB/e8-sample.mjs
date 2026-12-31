// E8: the app's sample building rebuilt in Node with the same kernel calls as app.js:2678-2732, to measure a
// whole-document snapshot the way serializeDoc writes it (app.js:101-110), and how the faces divide between
// the root model and the group definitions (the natural lock units).
import { K, load, newModel, must, gz, summary } from './lib.mjs';
await load('ana');
const FT = 0.3048;
const P = (x, y, z) => [x * FT, y * FT, z * FT];
const rect = (x0, y0, x1, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
const T = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const doc = { root: { model: newModel(), colors: new Map() }, defs: [], insts: [] };
let n = 0;
const group = (name, model, colors = new Map(), places = [T(0, 0, 0)]) => {
    const id = `d-${n++}`; doc.defs.push({ id, name, model, colors });
    for (const m of places) doc.insts.push({ id: `i-${n++}`, defId: id, matrix: m });
};
const box = async (a, b) => { const m = newModel(); must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(a[0], a[1], b[0], b[1], a[2]) }, height: (b[2] - a[2]) * FT }), 'Box'); return m; };
const paintAll = (model, color) => new Map(K.query(model).faceIds().map((f) => [f, color]));

const t0 = performance.now();
const m = doc.root.model, q = K.query(m);
let verbs = 0;
const k = async (p) => { verbs++; return must(await p, 'verb'); };
let r = await k(K.draw.rectangle(m, { corners: rect(0, 0, 16, 12, 0) }));
r = await k(K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }));
const inner = r.value.ids[0], fresh = new Set(r.created.vertices);
await k(K.erase(m, { entityIds: q.edgeIds().filter((id) => { const e = q.edge(id); return fresh.has(e.start) !== fresh.has(e.end); }) }));
await k(K.erase(m, { entityIds: [inner] }));
await k(K.offset(m, { mode: 'push', faceIds: [q.faceIds()[0]], distance: 8 * FT }));
const opening = async (corners) => { const o = await k(K.draw.rectangle(m, { corners })); await k(K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.5 * FT })); };
await opening([P(6.5, 0, 0), P(9.5, 0, 0), P(9.5, 0, 6.75), P(6.5, 0, 6.75)]);
await opening([P(1.75, 0, 3), P(4.75, 0, 3), P(4.75, 0, 6.5), P(1.75, 0, 6.5)]);
await opening([P(11.25, 0, 3), P(14.25, 0, 3), P(14.25, 0, 6.5), P(11.25, 0, 6.5)]);
await opening([P(16, 4, 3), P(16, 8, 3), P(16, 8, 6.5), P(16, 4, 6.5)]);
await opening([P(0, 8, 3), P(0, 4, 3), P(0, 4, 6.5), P(0, 8, 6.5)]);
await opening([P(10, 12, 3), P(6, 12, 3), P(6, 12, 6.5), P(10, 12, 6.5)]);
const roof = newModel(), rq = K.query(roof);
r = await k(K.draw.rectangle(roof, { corners: rect(-1, -1, 17, 13, 8) }));
await k(K.offset(roof, { mode: 'push', faceIds: r.created.faces, distance: 0.4 * FT }));
r = await k(K.draw.line(roof, { points: [P(-1, 6, 8.4), P(17, 6, 8.4)] }));
await k(K.transformEntities(roof, { entityIds: r.value.halfEdgeIds, matrix: { elements: T(0, 0, 4.2 * FT) } }, { bend: 'fold' }));
group('Roof', roof, new Map(rq.faceIds().filter((f) => (rq.face(f).normal?.[2] ?? 0) > 0.2).map((f) => [f, '#a8482e'])));
verbs += 4; // the four boxes below are one verb each
const floor = await box([0.5, 0.5, 0], [15.5, 11.5, 0.25]); group('Floor', floor, paintAll(floor, '#c9a27a'));
const deck = await box([4, -5, 0], [12, 0, 0.5]); group('Porch deck', deck, paintAll(deck, '#c9a27a'));
const post = await box([-1 / 6, -1 / 6, 0], [1 / 6, 1 / 6, 7]);
group('Post', post, paintAll(post, '#f5f1e8'), [[4.5, -4.5], [11.5, -4.5], [4.5, -0.5], [11.5, -0.5]].map(([x, y]) => T(x * FT, y * FT, 0.5 * FT)));
const canopy = await box([3.5, -5.5, 7.5], [12.5, 0, 7.9]); group('Porch roof', canopy, paintAll(canopy, '#a8482e'));
const buildMs = performance.now() - t0;

// serializeDoc (app.js:101-110)
const part = (p) => ({ mesh: K.saveModel(p.model), colors: [...p.colors] });
const file = { app: 'plumbline', version: 1, units: 'ftin', root: part(doc.root), defs: doc.defs.map((d) => ({ id: d.id, name: d.name, ...part(d) })), insts: doc.insts };
const text = JSON.stringify(file);
const envelope = JSON.stringify({ ...file, root: { colors: file.root.colors }, defs: file.defs.map(({ mesh, ...d }) => d) });
const rows = [{ part: 'root (walls)', ...summary(doc.root.model), bytes: JSON.stringify(file.root).length, gzip: gz(JSON.stringify(file.root)) }];
for (const d of file.defs) rows.push({ part: d.name, ...summary(doc.defs.find((x) => x.id === d.id).model), bytes: JSON.stringify(d).length, gzip: gz(JSON.stringify(d)) });
console.table(rows);
const total = rows.reduce((s, x) => s + x.faces, 0);
console.log(JSON.stringify({
    kernelVerbs: verbs, buildMs: Math.round(buildMs), documentBytes: text.length, documentGzip: gz(text),
    envelopeBytesWithoutMeshes: envelope.length, envelopeGzip: gz(envelope),
    instances: doc.insts.length, definitions: doc.defs.length, faces: total, rootShareOfFaces: +(rows[0].faces / total).toFixed(2), rootShareOfBytes: +(rows[0].bytes / text.length).toFixed(2),
}, null, 1));
