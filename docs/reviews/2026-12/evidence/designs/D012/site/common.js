export const enc = new TextEncoder();
export const sortKeys = (x) => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x;
export const canonical = (v) => enc.encode(JSON.stringify(sortKeys(v)));
export async function deflate(bytes) {
    const s = new CompressionStream('deflate-raw'); const w = s.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(s.readable).arrayBuffer());
}
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
export function openDb(name = 'plumbline-probe') {
    return new Promise((res, rej) => {
        const r = indexedDB.open(name, 1);
        r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('documents', { keyPath: 'id' }); d.createObjectStore('versions', { keyPath: ['document', 'version'] }); d.createObjectStore('entries', { keyPath: ['document', 'sha256'] }); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
}
export const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(true); tx.onabort = () => res(false); tx.onerror = (e) => { e.preventDefault?.(); }; });
export const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
// One autosave commit: a new entry, a version row and the library row's head, in one transaction.
export async function commit(db, doc, version, sha, data, durability) {
    const tx = db.transaction(['documents', 'versions', 'entries'], 'readwrite', durability ? { durability } : undefined);
    tx.objectStore('entries').put({ document: doc, sha256: sha, data: new Blob([data]) });
    tx.objectStore('versions').put({ document: doc, version, time: Date.now(), manifest: { entries: [{ path: `definitions/d/${version}.json`, sha256: sha, bytes: data.length }] } });
    tx.objectStore('documents').put({ id: doc, name: 'Probe', head: version, modified: Date.now() });
    return done(tx);
}
