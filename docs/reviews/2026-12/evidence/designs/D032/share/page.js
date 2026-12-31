// The page may contact only its own origin. The courier worker holds the one exception.
window.violations = []; addEventListener('securitypolicyviolation', (e) => violations.push(e.effectiveDirective + ' ' + e.blockedURI));
const w = new Worker('courier.js', { type: 'module' });
window.ask = (m) => new Promise((ok) => { w.onmessage = (e) => ok(e.data); w.postMessage(m); });
window.pageFetch = async (u) => { try { return (await fetch(u)).status; } catch (e) { return 'blocked: ' + e.message; } };
window.hash = () => location.hash;
const c = new BroadcastChannel('plumbline'); window.heard = []; c.onmessage = (e) => { if (e.data.ping) c.postMessage({ pong: e.data.ping }); else heard.push([e.data.pong, performance.now()]); };
window.ping = async (id) => { const t = performance.now(); c.postMessage({ ping: id }); for (;;) { const h = heard.find((x) => x[0] === id); if (h) return h[1] - t; await new Promise((r) => setTimeout(r, 0)); } };
window.ready = true;
