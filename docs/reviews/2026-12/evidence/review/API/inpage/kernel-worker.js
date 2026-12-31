// The app's own vendor bundle (kernel + three), loaded in a worker: no document, no window.
import { K, THREE } from '/vendor.js';
const t0 = performance.now();
await K.loadKernel();
const m = new K.Model();
const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] });
const p = await K.offset(m, { mode: 'push', faceIds: r.created.faces, distance: 2.5 });
const mp = K.query(m).massProperties();
postMessage({ ok: r.ok && p.ok, faces: K.query(m).counts().faceCount, volume: mp?.volume ?? null, hasDocument: typeof document, hasWindow: typeof window, three: typeof THREE.Matrix4, ms: +(performance.now() - t0).toFixed(1), error: r.error ?? p.error ?? null });
