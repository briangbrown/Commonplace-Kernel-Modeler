// Cross-version save/load, determinism and scale probe. Node only, small models.
import { writeFileSync, readFileSync } from 'node:fs';
const D = import.meta.dirname + '/../';
const load = async (v) => { const p = v === 'main' ? D + 'head/kernel-main.mjs' : v === 'dccf108' ? D + 'head/kernel-head.mjs' : D + `versions/v${v}/node_modules/@commonplace-technologies/kernel/index.js`; const K = await import(p); return K; };
const [,, mode, v] = process.argv;
const K = await load(v); await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
async function build(ctxOf) { // same edits through either API generation
    const old = !K.Model; const m = old ? new K.HalfEdgeMesh() : new K.Model(); const c = old ? K.meshVerbContext(m) : m;
    const chk = (l, r) => { if (!r.ok) throw new Error(l + ' ' + r.error?.code + ' ' + r.error?.message); return r; };
    const base = old ? { shape: 'rectangle', corners: rect(0, 0, 6, 4, 0) } : { kind: 'rectangle', corners: rect(0, 0, 6, 4, 0) };
    chk('cuboid', await K.draw.cuboid(c, { base, height: 3 }));
    const circ = chk('circle', await K.draw.circle(c, { center: [3, 2, 3], radius: 0.7, normal: [0, 0, 1] }));
    const w = chk('window', await K.draw.rectangle(c, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }));
    const faces = old ? [...m.faces.values()] : null;
    const area = (id) => old ? K.computeMassProperties : null;
    const cut = w.created.faces.length ? w.created.faces : w.created?.faceIds;
    let done = false; for (const id of cut) { const r = await K.offset(c, { mode: 'push', faceIds: [id], distance: -0.4 }); if (r.ok) { done = true; break; } }
    const cf = circ.created.faces; for (const id of cf) { const r = await K.offset(c, { mode: 'push', faceIds: [id], distance: 1.2 }); if (r.ok) break; }
    return old ? { m, doc: K.saveMesh ? K.saveMesh(m) : { mesh: m.toJSON() } } : { m, doc: K.saveModel(m) };
}
const info = (m) => { if (K.query && K.Model) { const q = K.query(m); return JSON.stringify(q.counts()) + ' vol ' + q.massProperties()?.volume + ' problems ' + K.validate(m).problems.length; } return `faces ${m.faces.size} edges/2he ${m.halfEdges.size} v ${m.vertices.size} vol ${K.computeSignedVolume(m)} problems ${K.validate(m).problems.length}`; };
if (mode === 'save') { const { m, doc } = await build(); writeFileSync(D + `out/doc-${v}.json`, JSON.stringify(doc)); console.log(v, 'saved', doc.formatVersion, 'top keys', Object.keys(doc).join(','), 'mesh keys', Object.keys(doc.mesh).join(','), '|', info(m)); }
if (mode === 'load') for (const w of process.argv.slice(4)) {
    const doc = JSON.parse(readFileSync(D + `out/doc-${w}.json`, 'utf8'));
    const r = K.Model ? K.loadModel(doc, { tolerances: 'keep' }) : K.loadMesh(doc); const m = r.model || r.mesh;
    console.log(`written by ${w}, read by ${v}:`, r.ok ? info(m) : 'REFUSED ' + JSON.stringify(r.error || r));
    if (r.ok) { const s = K.Model ? K.saveModel(m) : K.saveMesh(m); const a = JSON.stringify(doc.mesh), b = JSON.stringify(s.mesh); console.log('   resaved records identical:', a === b, a.length, b.length, '| top keys lost:', Object.keys(doc).filter((k) => !(k in s)).join(',') || 'none'); }
}
if (mode === 'det') { // canonicalise ids by first appearance; compare two runs in one process
    const canon = (d) => { const map = new Map(); return JSON.stringify(d.mesh).replace(/"operationId":"[^"]+"/g, '"operationId":0').replace(/"[a-z0-9]{8}_[a-z0-9]+"/g, (s) => { if (!map.has(s)) map.set(s, `"#${map.size}"`); return map.get(s); }); };
    const a = canon((await build()).doc), b = canon((await build()).doc); console.log(v, 'two runs equal after renaming ids:', a === b, a.length); writeFileSync(D + `out/canon-${v}-${process.argv[4]}.txt`, a);
}
if (mode === 'scale') for (const s of [1e-5, 1e-4, 1e-3, 1e-2, 1, 1e2, 1e4, 1e6]) for (const off of [0, 1e6]) {
    const P = (p) => p.map((x) => x * s + off);
    try {
        const m = new K.Model(), q = K.query(m); const step = [];
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 6, 4, 0).map(P) }, height: 3 * s }); step.push('box ' + (r.ok ? 'ok' : r.error.code));
        if (r.ok) { const w = await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]].map(P) }); step.push('window ' + (w.ok ? 'f' + w.created.faces.length : w.error.code));
            let c = null; for (const id of w.ok ? w.created.faces : []) { c = await K.offset(m, { mode: 'push', faceIds: [id], distance: -0.4 * s }); if (c.ok) break; } step.push('cut ' + (c ? (c.ok ? 'ok' : c.error.code) : '-'));
            const o = new K.Model(); const k = await K.draw.cuboid(o, { base: { kind: 'rectangle', corners: rect(4, 3, 8, 8, 1).map(P) }, height: 4 * s }); const u = k.ok ? await K.subtract(m, { other: o }) : k; step.push('subtract ' + (u.ok ? u.value.engine : u.error.code)); }
        const vol = q.massProperties()?.volume; step.push('vol/s^3 ' + (vol == null ? 'null' : (vol / s ** 3).toPrecision(9)) + ' problems ' + K.validate(m).problems.length);
        console.log(`scale ${s} offset ${off}:`, step.join(' | '));
    } catch (e) { console.log(`scale ${s} offset ${off}: THREW ${e.message}`); }
}
