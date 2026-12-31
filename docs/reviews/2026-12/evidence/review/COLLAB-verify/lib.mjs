// Shared helpers for the COLLAB experiments. Plain Node, no browser.
// Usage: import { K, load, seq, canon, sha, ... } from './lib.mjs'
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const ROOT = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel';
export const K = await import(`${ROOT}/index.js`);
export const KROOT = ROOT;

export async function load(writer) {
    if (writer) await K.loadKernel({ writer }); else await K.loadKernel();
}

export const sha = (s) => createHash('sha256').update(typeof s === 'string' ? s : JSON.stringify(s)).digest('hex').slice(0, 16);
export const gz = (s) => gzipSync(Buffer.from(s), { level: 9 }).length;

// The app makes every model this way (app.js:74).
export const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });

export const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what} refused: ${r?.error?.code} ${r?.error?.message}`); return r; };

/** A fixed sequence of verbs like the ones the app's tools issue. Returns the log of what was sent. */
export async function seq(model) {
    const q = K.query(model);
    const log = [];
    const run = async (verb, params, options) => {
        const fn = verb.startsWith('draw.') ? K.draw[verb.slice(5)] : K[verb];
        const r = must(await fn(model, params, options), verb);
        log.push({ verb, params, ...(options ? { options } : {}) });
        return r;
    };
    // a 4 x 3 slab pushed up 2.5
    let r = await run('draw.rectangle', { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] });
    r = await run('offset', { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 });
    // a window drawn on the front wall (y = 0) and pushed in 0.2
    r = await run('draw.rectangle', { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] });
    r = await run('offset', { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 });
    // a ridge line across the top, moved up 1 (folds the top into a gable)
    r = await run('draw.line', { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] });
    await run('transformEntities', { entityIds: r.value.halfEdgeIds, matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }, { bend: 'fold' });
    // a circle on the right wall (x = 4), pushed in 0.1
    const pick = q.pickFace([10, 1.5, 1], [-1, 0, 0]);
    r = await run('draw.circle', { center: [4, 1.5, 1], radius: 0.4, normal: [1, 0, 0], hostFaceId: pick.faceId });
    await run('offset', { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.1 });
    return log;
}

/** All ids of a saved mesh document, in record order. */
export function idsOf(doc) {
    const out = [];
    for (const k of ['vertices', 'halfEdges', 'faces']) for (const r of doc.mesh[k]) out.push(r.id);
    return out;
}

/** The save with every volatile field taken out, and optionally every entity id renamed by first appearance. */
export function canon(doc, { renameIds = false, dropLineage = true } = {}) {
    const ids = new Set(idsOf(doc));
    // carriers have ids of their own, some derived from an entity id plus a suffix (`<id>c1`)
    for (const k of ['carriers', 'carrierOfFace', 'carrierOfHalfEdge']) for (const r of doc.mesh[k] || []) { ids.add(r.id); if (r.carrier) ids.add(r.carrier); }
    const names = new Map();
    const name = (id) => { if (!names.has(id)) names.set(id, `#${names.size}`); return names.get(id); };
    const walk = (x, key) => {
        if (typeof x === 'string') return renameIds && ids.has(x) ? name(x) : x;
        if (Array.isArray(x)) return x.map((y) => walk(y, key));
        if (x && typeof x === 'object') {
            const o = {};
            for (const [k, v] of Object.entries(x)) {
                if (k === 'operationId') continue;                 // random per step (ModelRerun.ts withoutRunIds)
                if (dropLineage && k === 'lineage') continue;
                o[renameIds && ids.has(k) ? name(k) : k] = walk(v, k);
            }
            return o;
        }
        return x;
    };
    const { version, since, merged, ...rest } = doc;        // version is a fresh UUID per save
    return JSON.stringify(walk(rest, null));
}

export function summary(model) {
    const q = K.query(model);
    const c = q.counts();
    const mp = q.massProperties?.();
    return { faces: c.faceCount, edges: c.edgeCount, vertices: c.vertexCount, volume: mp && typeof mp.volume === 'number' ? +mp.volume.toFixed(9) : null, problems: K.validate(model).problems.length };
}
