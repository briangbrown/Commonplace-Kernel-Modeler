// Shared helpers for D032's merge probes. Node, kernel 0.2.0 as installed.
const ROOT = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel';
export const K = await import(`${ROOT}/index.js`);
await K.loadKernel({ writer: 'ana' });
export const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 144 }) });
export const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r; };
export const save = (m) => JSON.parse(JSON.stringify(K.saveModel(m)));
export const open = (d) => { const r = K.loadModel(JSON.parse(JSON.stringify(d)), { tolerances: 'keep' }); if (!r.ok) throw new Error(r.error.code); return r.model; };
// D011's stored form: the records and the format date, nothing else.
export const stored = (d) => ({ format: d.format, formatVersion: d.formatVersion, mesh: d.mesh });
// The stored form with the lineage storage keeps beside it (D010, D012), but no edit list.
export const withLineage = (d, base) => ({ ...stored(d), version: d.version, since: { version: base.version, became: d.since.became } });
const sortKeys = (x) => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x;
// Records compared as sets by id: order of a table does not count.
export const canon = (mesh) => { const o = {}; for (const k of Object.keys(mesh).sort()) { const v = mesh[k]; o[k] = Array.isArray(v) && v.every((r) => r && typeof r.id === 'string') ? [...v].sort((a, b) => a.id < b.id ? -1 : 1).map(sortKeys) : sortKeys(v); } return JSON.stringify(o); };
export const box = async (m, x, y, z, w, d, h) => { const r = must(await K.draw.rectangle(m, { corners: [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]] }), 'rect'); return must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push'); };
export const pick = (m, from, dir) => K.query(m).pickFace(from, dir)?.faceId;
export const push = async (m, f, d) => must(await K.offset(m, { mode: 'push', faceIds: [f], distance: d }), 'push');
export const rect = async (m, corners) => must(await K.draw.rectangle(m, { corners }), 'rect');
export const windowFront = async (m, x, z = 1, w = 1, h = 1, depth = -0.2) => { const r = await rect(m, [[x, 0, z], [x + w, 0, z], [x + w, 0, z + h], [x, 0, z + h]]); await push(m, r.created.faces[0], depth); };
export const facts = (m) => { const q = K.query(m), c = q.counts(); const v = q.massProperties?.()?.volume; const p = K.validate(m).problems; const open = q.bodies().filter((b) => { try { return !(b.closed ?? q.body?.(b.id)?.closed ?? true) } catch { return false } }).length; return { faces: c.faceCount, vol: v == null ? null : +v.toFixed(6), problems: p.length, open }; };
export const idsOf = (mesh) => new Set(['vertices', 'halfEdges', 'faces'].flatMap((k) => mesh[k].map((r) => r.id)));
