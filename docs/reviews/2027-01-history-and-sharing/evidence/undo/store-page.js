// The history store as proposed: one table of steps (append only), one row per document that names its head.
const open = (n, v = 1) => new Promise((ok, no) => { const q = indexedDB.open(n, v); q.onupgradeneeded = () => { const d = q.result; if (!d.objectStoreNames.contains('steps')) { d.createObjectStore('steps', { keyPath: ['document', 'n'] }); d.createObjectStore('documents', { keyPath: 'id' }); } }; q.onblocked = () => no(new Error('blocked')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const ask = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const done = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(t.error ?? new Error('aborted')); });
const noise = (n) => { const b = new Uint8Array(n); for (let p = 0; p < n; p += 65536) crypto.getRandomValues(b.subarray(p, Math.min(n, p + 65536))); return b; };
// one step and the new head in one transaction; refused when the head is not the one expected
async function append(db, doc, expect, step, { guard = true, durability = 'strict' } = {}) {
  const t = db.transaction(['steps', 'documents'], 'readwrite', { durability }), end = done(t); end.catch(() => {});
  const row = (await ask(t.objectStore('documents').get(doc))) ?? { id: doc, head: 0, tip: null };
  if (guard && row.tip !== expect) { t.abort(); await end.catch(() => {}); return { ok: false, code: 'storage.elsewhere', tip: row.tip, head: row.head }; }
  const n = (guard ? row.head : step.n0) + 1; t.objectStore('steps').put({ document: doc, n, before: expect, after: step.after, data: step.data }); t.objectStore('documents').put({ ...row, head: n, tip: step.after });
  await end; return { ok: true, n };
}
async function check(db, doc) { // the chain from the head back to the first step
  const row = await ask(db.transaction('documents').objectStore('documents').get(doc)), all = await ask(db.transaction('steps').objectStore('steps').getAll(IDBKeyRange.bound([doc], [doc, []])));
  let at = row?.tip ?? null, whole = true; for (let i = all.length - 1; i >= 0; i--) { if (all[i].after !== at || all[i].n !== i + 1) { whole = false; break; } at = all[i].before; } return { head: row?.head ?? 0, rows: all.length, whole: whole && at === null };
}
window.H = { open, ask, done, noise, append, check };
