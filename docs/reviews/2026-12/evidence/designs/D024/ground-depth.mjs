// Wrong pixels of three thin slabs (D020, section 1), with a far plane and without one. Run: node ground-depth.mjs
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = process.env.PLUMBLINE;
const { chromium } = createRequire(root + '/')('playwright');
const PAGE = `<!doctype html><script type="module">
import * as T from './three.module.js';
const W = 1200, H = 800;
window.wrong = (dist, near, far) => {
    const r = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), s = new T.Scene();
    r.setSize(W, H, false);
    s.background = new T.Color(0);
    const o = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const white = new T.MeshBasicMaterial({ color: 0xffffff, ...o }), blue = new T.MeshBasicMaterial({ color: 0x0000ff, ...o });
    // slabs of 10, 20 and 50 mm: a white top over a blue underside, which must not show from above
    [0.01, 0.02, 0.05].forEach((t, i) => [[white, t], [blue, 0]].forEach(([m, z]) => {
        const face = new T.Mesh(new T.PlaneGeometry(20, 20), m);
        face.position.set(i * 24, 0, z);
        s.add(face);
    }));
    const c = new T.Vector3(24, 0, 0), cam = new T.PerspectiveCamera(35, W / H, near, far ?? 1e5), zoom = Math.max(1, dist / 60);
    cam.up.set(0, 0, 1);
    cam.position.copy(c).addScaledVector(new T.Vector3(0.3, 0.8, -0.5).normalize(), -dist);
    cam.lookAt(c);
    cam.setViewOffset(W, H, W / 2 - W / 2 / zoom, H / 2 - H / 2 / zoom, W / zoom, H / zoom);
    if (far === null) {
        const e = cam.projectionMatrix.elements;
        e[10] = -1;
        e[14] = -2 * near;
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    r.render(s, cam);
    const g = r.getContext(), p = new Uint8Array(W * H * 4);
    g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, p);
    let good = 0, bad = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 2] > 128) p[i] > 128 ? good++ : bad++;
    r.dispose();
    r.forceContextLoss();
    return ((100 * bad) / (good + bad)).toFixed(2);
};
window.ready = true;
</script>`;
const server = http.createServer((q, a) => {
    if (q.url === '/') return a.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    const file = path.join(root, 'node_modules/three/build', path.basename(q.url));
    if (!fs.existsSync(file)) return a.writeHead(404).end();
    a.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch(), page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction('window.ready');
for (const d of [170, 300, 1000, 6200]) {
    const near = Math.min(d - 40, (d * 0.5) / Math.hypot(0.3, 0.8, 0.5)) / 2, out = []; // D020's rule
    for (const far of [d + 40, null]) out.push(await page.evaluate((v) => window.wrong(...v), [d, near, far]));
    console.log(`${d} m, near plane ${near.toFixed(0)} m: far plane just behind the slabs ${out[0]} %, no far plane ${out[1]} %`);
}
await browser.close();
server.close();
