import { canonical, deflate, sha256, openDb, commit } from './common.js';
const db = await openDb('plumbline-probe-worker');
postMessage({ ready: true, features: { indexedDB: typeof indexedDB, locks: typeof navigator.locks, CompressionStream: typeof CompressionStream, subtle: typeof crypto?.subtle, storage: typeof navigator.storage?.estimate } });
onmessage = async (e) => {
    const t0 = performance.now(); const bytes = canonical(e.data.form);
    const t1 = performance.now(); const z = await deflate(bytes);
    const t2 = performance.now(); const sha = await sha256(bytes);
    const t3 = performance.now(); const ok = await commit(db, 'doc', 'v' + e.data.n, sha, z);
    const t4 = performance.now();
    postMessage({ n: e.data.n, canonical: t1 - t0, deflate: t2 - t1, sha: t3 - t2, commit: t4 - t3, ok, raw: bytes.length, packed: z.length });
};
