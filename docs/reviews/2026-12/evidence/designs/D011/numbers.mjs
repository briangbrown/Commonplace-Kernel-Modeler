// D011 probe G: which numbers does a full kernel save hold, and how large is the largest outside the records?
// Run: node numbers.mjs
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
const must = (r, w) => { if (!r.ok) throw new Error(w + ': ' + JSON.stringify(r.error)); return r; };
const box = (m, x, h = 1) => K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] }, height: h });
const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
must(await box(m, 0), 'box');
const r = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' });
must(await box(r.model, 3), 'box');
const s = K.saveModel(r.model);
const scan = (v, acc) => {
    if (typeof v === 'number') { acc.n++; acc.max = Math.max(acc.max, Math.abs(v)); if (!Number.isInteger(v)) acc.fractions++; }
    else if (v && typeof v === 'object') for (const x of Object.values(v)) scan(x, acc);
    return acc;
};
const out = { wrapperKeys: Object.keys(s), typeofVersion: typeof s.version, version: String(s.version).slice(0, 40) };
for (const k of Object.keys(s)) out['numbers.' + k] = scan(s[k], { n: 0, max: 0, fractions: 0 });
out.tolerances = s.tolerances;
out.sinceKeys = s.since ? Object.keys(s.since) : null;
console.log(JSON.stringify(out, null, 1));
