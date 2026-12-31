// How often does a finger that lands a little off still take the intended snap point?
import { open } from './browser.mjs';
const views = { laptop: [1360, 860], tablet: [820, 1180], phone: [390, 844] };
for (const [name, [width, height]] of Object.entries(views)) {
  const { page, close } = await open({ query: '?sample', context: { viewport: { width, height } } });
  // the viewport alone, as a review layout would show it
  await page.evaluate(() => { for (const s of ['#top', '#tools', '#side', '#bottom']) document.querySelector(s).style.display = 'none'; const a = document.querySelector('#app').style; a.gridTemplate = '"view" 1fr / 1fr'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { plumbline.setView('iso'); plumbline.zoomFit(); });
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const P = plumbline, T = P.THREE, pts = [];
    const add = (part, m) => {
      const s = part.geo?.snap; if (!s) return;
      for (const v of s.verts) pts.push({ k: 0, p: new T.Vector3(...v.p).applyMatrix4(m) });
      for (const v of s.mids) pts.push({ k: 1, p: new T.Vector3(...v.p).applyMatrix4(m) });
    };
    P.infer(100, 100);
    const I = new T.Matrix4(); add(P.doc.root, I);
    const defs = P.doc.defs;
    for (const i of P.doc.insts) add(P.defOf(i), i.matrix);
    const box = document.querySelector('#view').getBoundingClientRect();
    const vis = [];
    for (const t of pts) {
      const s = P.screenOf([t.p.x, t.p.y, t.p.z]);
      if (s.behind || s.x < 0 || s.y < 0 || s.x > box.width || s.y > box.height) continue;
      const h = P.infer(s.x, s.y); if (!h || !h.p || h.p.distanceTo(t.p) > 1e-4) continue;
      if (vis.some((v) => Math.hypot(v.x - s.x, v.y - s.y) < 0.5)) continue;
      vis.push({ k: t.k, x: s.x, y: s.y });
    }
    const out = { view: [box.width, box.height], all: pts.length, visible: vis.length };
    const near = vis.map((v) => Math.min(...vis.filter((w) => w !== v).map((w) => Math.hypot(w.x - v.x, w.y - v.y))));
    out.neighborWithin = Object.fromEntries([11, 22, 33, 44].map((d) => [d, +(near.filter((n) => n < d).length / vis.length).toFixed(3)]));
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    out.taps = {};
    for (const err of [8, 16]) for (const reach of [11, 16, 22, 33]) for (const zoom of [1, 3]) {
      let right = 0, wrong = 0, none = 0;
      for (const v of vis) for (let i = 0; i < 200; i++) {
        const a = rnd() * 6.283185, d = err * Math.sqrt(rnd()), x = v.x * zoom + d * Math.cos(a), y = v.y * zoom + d * Math.sin(a);
        let best = null;
        for (const w of vis) { const dd = Math.hypot(w.x * zoom - x, w.y * zoom - y); if (dd > reach) continue; if (!best || w.k < best.k || (w.k === best.k && dd < best.dd)) best = { ...w, dd, w }; }
        if (!best) none++; else if (best.w === v) right++; else wrong++;
      }
      const n = right + wrong + none; out.taps[`error ${err}, reach ${reach}, zoom ${zoom}`] = [right, wrong, none].map((c) => +(100 * c / n).toFixed(1)).join(' / ');
    }
    return out;
  }).catch((e) => ({ error: e.message }));
  console.log(name, JSON.stringify(r, null, 1));
  await close();
}
