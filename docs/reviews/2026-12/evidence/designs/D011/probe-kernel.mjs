// D011 probe A: how the kernel's saved form behaves when Plumbline keeps only the records.
// Run: node probe-kernel.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const box = (m, x, h = 1) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] }, height: h });
const out = {};

const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
must(await box(m, 0), 'box'); must(await box(m, 3), 'box');
const s1 = K.saveModel(m), s2 = K.saveModel(m);
out.wrapperKeys = Object.keys(s1);
out.meshKeys = Object.keys(s1.mesh);
const t1 = JSON.stringify(s1.mesh);
out.twoSavesMeshEqual = t1 === JSON.stringify(s2.mesh);
out.twoSavesStampDiffer = s1.version !== s2.version;
out.newModelHasSince = 'since' in s1;

// 1. A wrapper rebuilt from format, formatVersion and the records only.
const rebuilt = () => ({ format: s1.format, formatVersion: s1.formatVersion, mesh: JSON.parse(t1) });
const r1 = K.loadModel(rebuilt(), { tolerances: 'keep' });
out.rebuiltLoads = r1.ok;
const s3 = K.saveModel(r1.model);
out.rebuiltResaveMeshEqual = JSON.stringify(s3.mesh) === t1;
out.rebuiltResaveKeys = Object.keys(s3);
must(await box(r1.model, 6), 'box on loaded');
const s4 = K.saveModel(r1.model);
out.afterEditOnRebuiltKeys = Object.keys(s4);
out.afterEditSinceKeys = s4.since ? Object.keys(s4.since) : null;
out.afterEditSinceEdits = s4.since?.edits?.length ?? null;
out.validateRebuilt = K.validate(r1.model).problems.length;

// 2. The full wrapper, for comparison: does an edit after load add `since`?
const r2 = K.loadModel(JSON.parse(JSON.stringify(s1)), { tolerances: 'keep' });
must(await box(r2.model, 6), 'box on loaded');
const s5 = K.saveModel(r2.model);
out.afterEditOnFullKeys = Object.keys(s5);
out.afterEditOnFullEdits = s5.since?.edits?.length ?? null;
out.sinceShareOfSave = s5.since ? +(JSON.stringify(s5.since).length / JSON.stringify(s5).length).toFixed(3) : null;

// 3. A bare payload, and a newer format date with and without the wrapper.
out.bareLoads = K.loadModel(JSON.parse(t1), { tolerances: 'keep' }).ok;
const newer = K.loadModel({ ...rebuilt(), formatVersion: '2099-01-01' }, { tolerances: 'keep' });
out.newerWrapper = newer.ok ? 'loaded' : newer.error.code;
const older = K.loadModel({ ...rebuilt(), formatVersion: '2020-01-01' }, { tolerances: 'keep' });
out.olderWrapper = older.ok ? 'loaded' : older.error.code;

// 4. Keys the kernel does not know: at the top of the records and inside one face record.
const u = rebuilt(); u.mesh.zzUnknown = { keep: 'me' }; u.mesh.faces[0] = { ...u.mesh.faces[0], zzUnknown: 7 };
const r4 = K.loadModel(u, { tolerances: 'keep' });
const t4 = JSON.stringify(K.saveModel(r4.model).mesh);
out.unknownKeysLoad = r4.ok;
out.unknownKeysWrittenBack = t4.includes('zzUnknown');
out.unknownKeysResaveEqualsOriginal = t4 === t1;

// 5. Shape of the records: depth, node count, longest string, largest number.
function shape(v) {
    let depth = 0, nodes = 0, longest = 0, maxAbs = 0, nonFinite = 0, keys = new Set();
    (function walk(x, d) {
        nodes++; if (d > depth) depth = d;
        if (typeof x === 'string') { if (x.length > longest) longest = x.length; }
        else if (typeof x === 'number') { if (!Number.isFinite(x)) nonFinite++; else if (Math.abs(x) > maxAbs) maxAbs = Math.abs(x); }
        else if (Array.isArray(x)) for (const y of x) walk(y, d + 1);
        else if (x && typeof x === 'object') for (const k in x) { keys.add(k); walk(x[k], d + 1); }
    })(v, 1);
    return { depth, nodes, longest, maxAbs, nonFinite, distinctKeys: keys.size };
}
out.shapeTwoBoxes = shape(s1.mesh);

// 6. Undo returns the same record text (repeat of D010's check on this form).
const before = JSON.stringify(K.saveModel(m).mesh);
must(await box(m, 9), 'box'); await K.undo(m);
out.undoRestoresText = JSON.stringify(K.saveModel(m).mesh) === before;

// 7. Key order: are the records already written with sorted keys?
const sorted = (x) => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x;
out.kernelKeysAlreadySorted = JSON.stringify(sorted(s1.mesh)) === t1;
out.sortedRoundTripLoads = K.loadModel({ format: s1.format, formatVersion: s1.formatVersion, mesh: sorted(JSON.parse(t1)) }, { tolerances: 'keep' }).ok;
const rs = K.loadModel({ format: s1.format, formatVersion: s1.formatVersion, mesh: sorted(JSON.parse(t1)) }, { tolerances: 'keep' });
out.sortedThenResaveEqualsOriginal = JSON.stringify(K.saveModel(rs.model).mesh) === t1;

console.log(JSON.stringify(out, null, 2));
