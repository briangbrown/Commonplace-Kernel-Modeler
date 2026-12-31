import { canonical, deflate, sha256, openDb, commit, done, req } from './common.js';
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const r1 = (x) => Math.round(x * 10) / 10;
// Longest stall of the main thread while a promise is pending, seen by a message-channel ticker.
async function stall(promise) {
    let last = performance.now(), worst = 0, on = true; const ch = new MessageChannel();
    ch.port1.onmessage = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (on) ch.port2.postMessage(0); };
    ch.port2.postMessage(0);
    const value = await promise; on = false; worst = Math.max(worst, performance.now() - last);
    return { value, worst };
}
window.probe = async () => {
    const out = {};
    out.features = {
        indexedDB: typeof indexedDB, locks: typeof navigator.locks, BroadcastChannel: typeof BroadcastChannel,
        estimate: typeof navigator.storage?.estimate, persist: typeof navigator.storage?.persist, getDirectory: typeof navigator.storage?.getDirectory,
        showSaveFilePicker: typeof window.showSaveFilePicker, showOpenFilePicker: typeof window.showOpenFilePicker,
        getAsFileSystemHandle: typeof DataTransferItem?.prototype?.getAsFileSystemHandle, CompressionStream: typeof CompressionStream, secure: isSecureContext,
    };
    const est = await navigator.storage.estimate();
    out.storage = { quotaMB: Math.round(est.quota / 1e6), usageKB: Math.round(est.usage / 1e3), persistedBefore: await navigator.storage.persisted(), persistGranted: await navigator.storage.persist() };
    const worker = new Worker('worker.js', { type: 'module' });
    const wready = await new Promise((res) => { worker.onmessage = (e) => res(e.data); });
    out.workerFeatures = wready.features;
    const db = await openDb();
    for (const name of ['def402', 'def2400']) {
        const form = JSON.parse(await (await fetch(name + '.json')).text());
        const o = { canonical: [], deflateWall: [], deflateStall: [], sha: [], commitDefault: [], commitStrict: [], post: [], workerTotal: [], workerStall: [], clone: [] };
        let bytes, z, sha, w;
        for (let i = 0; i < 7; i++) {
            let t = performance.now(); bytes = canonical(form); o.canonical.push(performance.now() - t);
            t = performance.now(); const s = await stall(deflate(bytes)); z = s.value; o.deflateWall.push(performance.now() - t); o.deflateStall.push(s.worst);
            t = performance.now(); sha = await sha256(bytes); o.sha.push(performance.now() - t);
            t = performance.now(); await commit(db, name, 'a' + i, sha + i, z); o.commitDefault.push(performance.now() - t);
            t = performance.now(); await commit(db, name, 's' + i, sha + 's' + i, z, 'strict'); o.commitStrict.push(performance.now() - t);
            t = performance.now(); structuredClone(form); o.clone.push(performance.now() - t);
            const reply = new Promise((res) => { worker.onmessage = (e) => res(e.data); });
            t = performance.now(); worker.postMessage({ form, n: name + i }); o.post.push(performance.now() - t);
            const sw = await stall(reply); w = sw.value; o.workerTotal.push(performance.now() - t); o.workerStall.push(sw.worst);
        }
        const back = await req(db.transaction('entries').objectStore('entries').get([name, sha + '0']));
        const same = new Uint8Array(await back.data.arrayBuffer()).every((b, i) => b === z[i]);
        out[name] = { rawBytes: bytes.length, packedBytes: z.length, readBackEqual: same, medians: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r1(med(v))])), workerParts: { canonical: r1(w.canonical), deflate: r1(w.deflate), sha: r1(w.sha), commit: r1(w.commit) } };
    }
    // An aborted transaction leaves nothing.
    { const tx = db.transaction(['documents', 'entries'], 'readwrite'); tx.objectStore('entries').put({ document: 'ab', sha256: 'x', data: new Blob(['x']) }); tx.objectStore('documents').put({ id: 'ab', head: 'x' }); const d = done(tx); tx.abort(); await d;
      out.abort = { entry: (await req(db.transaction('entries').objectStore('entries').get(['ab', 'x']))) ?? null, head: (await req(db.transaction('documents').objectStore('documents').get('ab'))) ?? null }; }
    // A guarded head: the write goes through only if the head is the one this tab last wrote.
    { await commit(db, 'g', 'v1', 'h1', new Uint8Array(4));
      const tx = db.transaction(['documents'], 'readwrite'); const st = tx.objectStore('documents'); const row = await req(st.get('g'));
      const d = done(tx); if (row.head !== 'v0') tx.abort(); else st.put({ ...row, head: 'v2' }); out.guard = { completed: await d, head: (await req(db.transaction('documents').objectStore('documents').get('g'))).head }; }
    // A library of 200 rows, each with a 20 kB thumbnail.
    { const tx = db.transaction(['documents'], 'readwrite'); const thumb = new Uint8Array(20000); crypto.getRandomValues(thumb.subarray(0, 20000));
      for (let i = 0; i < 200; i++) tx.objectStore('documents').put({ id: 'lib' + i, name: 'Document ' + i, head: 'v', modified: i, bytes: 2e6, thumbnail: new Blob([thumb], { type: 'image/png' }) });
      await done(tx); const t = performance.now(); const rows = await req(db.transaction('documents').objectStore('documents').getAll()); out.library = { rows: rows.length, listMs: r1(performance.now() - t) }; }
    // A file handle kept in the database and used again.
    try { const dir = await navigator.storage.getDirectory(); const h = await dir.getFileHandle('probe.plumbline', { create: true });
      const tx = db.transaction(['documents'], 'readwrite'); tx.objectStore('documents').put({ id: 'fh', file: { name: h.name, handle: h } }); await done(tx);
      const row = await req(db.transaction('documents').objectStore('documents').get('fh')); const w = await row.file.handle.createWritable(); await w.write(new Uint8Array(1234)); await w.close();
      out.handle = { kind: row.file.handle.kind, same: await row.file.handle.isSameEntry(h), size: (await row.file.handle.getFile()).size, queryPermission: typeof row.file.handle.queryPermission === 'function' ? await row.file.handle.queryPermission({ mode: 'readwrite' }) : 'absent' };
    } catch (e) { out.handle = { error: String(e) }; }
    return out;
};
// Locks and writes at page close, driven from the outside.
window.hold = (name) => new Promise((got) => { navigator.locks.request(name, () => { got(true); return new Promise(() => {}); }); });
window.tryLock = (name) => navigator.locks.request(name, { ifAvailable: true }, async (l) => l !== null);
window.waitLock = async (name) => { const t = performance.now(); await navigator.locks.request(name, async () => {}); return performance.now() - t; };
window.armClose = async (key) => {
    const db = await openDb(); const big = new Uint8Array(240000);
    const write = (tag) => { const tx = db.transaction(['documents', 'entries'], 'readwrite'); tx.objectStore('entries').put({ document: key, sha256: tag, data: new Blob([big]) }); tx.objectStore('documents').put({ id: key + ':' + tag, at: Date.now() }); };
    addEventListener('pagehide', () => write('pagehide'));
    document.addEventListener('visibilitychange', () => { if (document.hidden) write('hidden'); });
    return true;
};
window.readClose = async (key) => { const db = await openDb(); const rows = await req(db.transaction('documents').objectStore('documents').getAll()); return rows.filter((r) => String(r.id).startsWith(key + ':')).map((r) => r.id); };
// The document record at the two reference sizes: what posting it to the worker costs the main thread.
window.probeRecord = async () => {
    const worker = new Worker('worker.js', { type: 'module' }); await new Promise((res) => { worker.onmessage = () => res(); });
    const id = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
    const out = {};
    for (const n of [2000, 20000]) {
        const instances = {}; for (let i = 0; i < n; i++) { const k = id(); instances[k] = { id: k, parent: id(), definition: id(), matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i * 1.5, i * 0.25, 0, 1], attributes: {} }; }
        const form = { id: id(), name: 'Probe', settings: { 'units.length': 'm', 'units.precision': 3 }, root: id(), definitions: {}, instances, objects: {}, ext: {} };
        const post = [], total = [], stalls = []; let w;
        for (let i = 0; i < 7; i++) {
            const reply = new Promise((res) => { worker.onmessage = (e) => res(e.data); });
            const t = performance.now(); worker.postMessage({ form, n: 'r' + n + i }); post.push(performance.now() - t);
            const s = await stall(reply); w = s.value; total.push(performance.now() - t); stalls.push(s.worst);
        }
        out[n] = { rawBytes: w.raw, packedBytes: w.packed, postMs: r1(med(post)), storedAfterMs: r1(med(total)), stallMs: r1(med(stalls)), worker: { canonical: r1(w.canonical), deflate: r1(w.deflate), commit: r1(w.commit) } };
    }
    return out;
};
