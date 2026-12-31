// Runs the acceptance geometry through the extracted core (sections 1-5) in plain Node:
// no browser, no DOM, no WebGL.   node make-core.mjs && node run-core.mjs
const t0 = performance.now();
const C = await import('./core.generated.mjs');
const { K, THREE, FT, doc, ops, selection, history, host, state } = C;
const tImport = performance.now() - t0;
const t1 = performance.now();
await K.loadKernel();
const tLoad = performance.now() - t1;

const V = (x, y, z) => new THREE.Vector3(x * FT, y * FT, z * FT);
const vol = (part = doc.root) => { const mp = part.q.massProperties(); return mp ? mp.volume / FT ** 3 : null; };
const problems = (part = doc.root) => K.validate(part.model).problems.length;
const closed = (part = doc.root) => part.q.bodies().map((b) => b.closed);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`  ${ok ? 'pass' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const near = (a, b, tol = 0.005) => a != null && Math.abs(a - b) < tol;
const lastStatus = () => host.status.at(-1);
const fresh = async () => { await ops.replaceDocument('New', { root: new C.Part(), defs: new Map(), insts: [] }); };
const faceAt = (part, pred) => part.q.faceIds().find((f) => pred(part.q.face(f), f));

console.log(`\nimport ${tImport.toFixed(0)} ms, loadKernel ${tLoad.toFixed(0)} ms, typeof document = ${typeof document}, typeof window = ${typeof window}`);

console.log('\n1. Walls from an offset ring, then a window and a door (acceptance check 1)');
{
    await fresh();
    const r = await ops.rectangle([V(0, 0, 0), V(20, 0, 0), V(20, 14, 0), V(0, 14, 0)]);
    check('rectangle 20 x 14 drawn', r && doc.root.q.counts().faceCount === 1);
    await ops.inset(r.faces[0], 0.5 * FT);
    check('offset 6" inward: two faces, eight edges (workaround 4)', doc.root.q.counts().faceCount === 2 && doc.root.q.counts().edgeCount === 8, JSON.stringify(doc.root.q.counts()));
    const ring = faceAt(doc.root, (f) => f.holes.length > 0);
    await ops.push(ring, 9 * FT);
    check('ring pushed 9 ft: 297.00 ft3', near(vol(), 297), vol()?.toFixed(4));
    check('closed, no validate problems', closed().length === 1 && closed()[0] && problems() === 0);
    check('floor moved to its own group and a note was raised (workaround 1)', doc.insts.length === 1 && /own group/.test(lastStatus().text), lastStatus().text);
    let w = await ops.rectangle([V(4, 0, 3), V(8, 0, 3), V(8, 0, 7), V(4, 0, 7)]);
    await ops.push(w.faces[0], -0.5 * FT);
    check('4 x 4 window cut: 289.00 ft3', near(vol(), 289), vol()?.toFixed(4));
    w = await ops.rectangle([V(12, 0, 0), V(15, 0, 0), V(15, 0, 7), V(12, 0, 7)]);
    await ops.push(w.faces[0], -0.5 * FT);
    check('3 x 7 door cut: 278.50 ft3', near(vol(), 278.5), vol()?.toFixed(4));
    check('closed, no validate problems', closed().every(Boolean) && problems() === 0);
}

console.log('\n2. Undo and redo through the transaction list');
{
    const n = history.undo.length, v = vol();
    for (let i = 0; i < 2; i++) await C.undoAction();
    check('two undos take the door back: 289.00 ft3', near(vol(), 289), vol()?.toFixed(4));
    for (let i = 0; i < 2; i++) await C.redoAction();
    check('two redos restore it', near(vol(), v) && history.undo.length === n, vol()?.toFixed(4));
}

console.log('\n3. Save and load (serializeDoc / deserializeDoc)');
{
    const text = JSON.stringify(C.serializeDoc());
    const next = C.deserializeDoc(JSON.parse(text));
    await ops.replaceDocument('Open', next);
    check('round trip keeps the volume and the group', near(vol(), 278.5) && doc.insts.length === 1 && problems() === 0, `${text.length} chars`);
    let msg = null; try { C.deserializeDoc({ not: 'ours' }); } catch (e) { msg = e instanceof C.Refusal ? e.message : 'not a Refusal'; }
    check('a foreign file is refused with a message', /not a Plumbline file/.test(msg || ''), msg);
}

console.log('\n4. Subtract one group from another (acceptance check 4)');
{
    await fresh();
    const box = async (x0, y0, w, d, h) => {
        const r = await ops.rectangle([V(x0, y0, 0), V(x0 + w, y0, 0), V(x0 + w, y0 + d, 0), V(x0, y0 + d, 0)]);
        await ops.push(r.faces[0], doc.root.q.face(r.faces[0]).normal[2] > 0 ? h * FT : -h * FT);
        C.clearSelection(); for (const f of doc.root.q.faceIds()) selection.faces.add(f);
        const g = await ops.makeGroup();
        return g.inst;
    };
    const small = await box(6, 2, 4, 4, 8), big = await box(0, 0, 8, 8, 5);
    const vs = doc.insts.map((i) => vol(C.defOf(i).part));
    check('two groups: 128 and 320 ft3', near(vs[0], 128) && near(vs[1], 320), vs.map((v) => v?.toFixed(2)).join(', '));
    await ops.boolean('subtract', big, small);
    const part = C.defOf(doc.insts[0]).part;
    check('subtract leaves one group of 280.00 ft3', doc.insts.length === 1 && near(vol(part), 280), vol(part)?.toFixed(4));
    check('closed, no problems', closed(part).every(Boolean) && problems(part) === 0);
}

console.log('\n5. Follow Me around a closed path (acceptance check 3, workarounds 2 and 3)');
{
    await fresh();
    await ops.rectangle([V(0, 0, 0), V(12, 0, 0), V(12, 8, 0), V(0, 8, 0)]);
    const roof = doc.root.q.faceIds()[0];
    const prof = await ops.line([V(6, 0, 0), V(6, 0, 1), V(6, -1, 1), V(6, -1, 0)], true);
    const q = doc.root.q, f = q.face(roof), ring = new Set(f.outline);
    const path = f.edgeIds.map((id) => q.edgeIdOf(id)).filter((id) => { const e = q.edge(id); return e && ring.has(e.start) && ring.has(e.end); });
    const profile = prof.faces[0] ?? q.faceIds().find((id) => id !== roof);
    const res = await ops.followMe(path, profile);
    const part = res && C.defOf(res.inst).part;
    check('44.00 ft3, one closed solid, no problems', part && near(vol(part), 44) && closed(part).length === 1 && closed(part)[0] && problems(part) === 0, part ? vol(part)?.toFixed(4) : lastStatus()?.text);
}

console.log('\n6. A refused edit reports through the status stub and records nothing');
{
    const n = history.undo.length;
    const r = await ops.push('no-such-face', 1);
    check('resolves to null; message only reachable through setStatus', r === null && history.undo.length === n && lastStatus().err, lastStatus().text);
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} headless checks passed.`);
console.log(`host calls made by sections 1-5 during the run: setStatus ${host.status.length}, syncView ${host.syncView}, clearPreview ${host.clearPreview}, activeTool().reset ${host.toolResets}`);
console.log(`state object keys read or written by sections 1-5: units, editInst (of ${Object.keys(state).length}: ${Object.keys(state).join(', ')})`);
process.exit(failed ? 1 : 0);
