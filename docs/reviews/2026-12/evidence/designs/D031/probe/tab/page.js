const link = new Worker('link.js'); const waiting = new Map(); let n = 0; window.violations = []; window.events = [];
document.addEventListener('securitypolicyviolation', (e) => violations.push(e.effectiveDirective + ' ' + e.blockedURI));
link.onmessage = (e) => { const { id, value } = e.data; if (id === 'event') { events.push(value); return; } waiting.get(id)(value); waiting.delete(id); };
window.ask = (what, ms = 4000) => Promise.race([new Promise((r) => { waiting.set(++n, r); link.postMessage({ id: n, what }); }), new Promise((r) => setTimeout(() => r('no answer in ' + ms + ' ms'), ms))]);
window.pageFetch = (url) => fetch(url, { method: 'POST', body: '{}' }).then((r) => 'status ' + r.status, (e) => 'refused: ' + e.message);
window.permission = async () => { const out = {}; for (const name of ['local-network-access', 'local-network', 'loopback-network']) { try { out[name] = (await navigator.permissions.query({ name })).state; } catch (e) { out[name] = 'unknown name'; } } return out; };
window.ready = true;
