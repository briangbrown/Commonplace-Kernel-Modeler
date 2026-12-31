// Seals bytes under a new key, puts them, gets them back and opens them. The key never leaves this browser.
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
onmessage = async ({ data }) => {
  try {
    if (data.fetch) { try { postMessage((await fetch(data.fetch)).status); } catch (e) { postMessage('blocked: ' + e.message); } return; }
    const bytes = new Uint8Array(data.size); for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const t0 = performance.now(); const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)); const t1 = performance.now();
    const put = await fetch(data.url, { method: 'PUT', body: new Blob([iv, sealed]) }); const back = new Uint8Array(await (await fetch(data.url)).arrayBuffer()); const t2 = performance.now();
    const open = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: back.subarray(0, 12) }, key, back.subarray(12))); const t3 = performance.now();
    let same = open.length === bytes.length; for (let i = 0; same && i < open.length; i += 997) same = open[i] === bytes[i];
    back[back.length - 1] ^= 1; let refused = false; try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv: back.subarray(0, 12) }, key, back.subarray(12)); } catch { refused = true; }
    postMessage({ put: put.status, extra: back.length - bytes.length, sealMs: +(t1 - t0).toFixed(1), openMs: +(t3 - t2).toFixed(1), same, alteredRefused: refused, key: hex(raw).length });
  } catch (e) { postMessage('failed: ' + e.message); }
};
