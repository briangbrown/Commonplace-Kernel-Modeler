// Light Node checks of the kernel alone: does it run without a DOM, what do ids look like,
// are they the same run to run, what does a save record about edits, and what does it say
// to a Plumbline document.   node node-kernel.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const t0 = performance.now();
await K.loadKernel();
const out = { loadKernelMs: +(performance.now() - t0).toFixed(1), hasDocument: typeof document, hasWindow: typeof window };

const m = new K.Model();
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] });
out.rect = { ok: r.ok, faces: r.created.faces, vertices: r.created.vertices, halfEdges: r.created.halfEdges.slice(0, 3), modelId: m.id };

// A dry run and canRun on a composite-free verb.
const dry = await K.offset(m, { mode: 'push', faceIds: r.created.faces, distance: 2 }, { dryRun: true });
out.dryRun = { ok: dry.ok, hasFrame: !!dry.value?.frame, created: dry.created.faces.length, facesAfterDry: K.query(m).counts().faceCount };
const can = await K.canRun(m, 'offset', { mode: 'push', faceIds: ['nope'] });
out.canRun = can;
const refused = await K.offset(m, { mode: 'push', faceIds: ['nope'], distance: 1 });
out.refusal = refused.error;

// What a save records: version stamps, and (after a load) the verbs run since, with their operands.
const d1 = K.saveModel(m);
const d1b = K.saveModel(m);
out.save = { keys: Object.keys(d1), version1: d1.version, version2: d1b.version, sameBytes: JSON.stringify(d1) === JSON.stringify(d1b) };
const loaded = K.loadModel(JSON.parse(JSON.stringify(d1)));
const m2 = loaded.model;
const p = await K.offset(m2, { mode: 'push', faceIds: r.created.faces, distance: 2 });
const l = await K.draw.line(m2, { points: [[0, 1.5, 2], [4, 1.5, 2]] });
const d2 = K.saveModel(m2);
out.since = { pushOk: p.ok, lineOk: l.ok, sinceVersionMatches: d2.since?.version === d1.version, edits: d2.since?.edits };
out.jsonRoundTripOfEdits = (() => { try { return JSON.stringify(d2.since?.edits).length; } catch (e) { return String(e); } })();

// What the kernel says to a Plumbline document, and to a kernel-mcp scene file.
const plumb = { app: 'plumbline', version: 1, units: 'ftin', root: { mesh: d1, colors: [] }, defs: [], insts: [] };
const lp = K.loadModel(plumb);
out.loadPlumblineDoc = lp.ok ? 'loaded' : lp.error;

// Process-wide state a script can reach through K.
out.processWide = { configureTolerances: typeof K.configureTolerances, toleranceSettings: typeof K.toleranceSettings, toleranceContext: typeof K.toleranceContext };
out.stats = { verbsExported: Object.keys(K).length, drawMembers: Object.keys(K.draw) };
console.log(JSON.stringify(out, null, 1));
