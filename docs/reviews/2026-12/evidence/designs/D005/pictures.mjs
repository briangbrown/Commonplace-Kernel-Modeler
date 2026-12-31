// Are screenshots of the viewport repeatable on software rendering?
// Three separate browser launches; each takes the sample, then a fixed edit, at 1360 x 860.
import { open } from './browser.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const shots = [];
for (let run = 0; run < 3; run++) {
  const t0 = Date.now();
  const { page, close, idle, errors } = await open({ query: '?sample' });
  await idle();
  await page.waitForTimeout(300);
  const view = page.locator('#view');
  const a = await view.screenshot();
  await page.evaluate(() => plumbline.setView('front')); await idle(); await page.waitForTimeout(300);
  const b = await view.screenshot();
  await page.evaluate(() => plumbline.setView('iso')); await idle(); await page.waitForTimeout(300);
  const c = await view.screenshot();
  const full = await page.screenshot();
  shots.push({ a, b, c, full });
  fs.writeFileSync(`shot-${run}-a.png`, a); fs.writeFileSync(`shot-${run}-b.png`, b);
  console.log(`run ${run}: sample ${sha(a)} front ${sha(b)} iso-again ${sha(c)} page ${sha(full)} errors ${errors.length} ${Date.now() - t0} ms`);
  await close();
}
// Pixel difference between run 0 and the others, decoded in a page.
const { page, close } = await open({ query: '?empty' });
async function diff(x, y) {
  return page.evaluate(async ([p, q]) => {
    const load = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const A = await load(p), B = await load(q);
    let n = 0, max = 0;
    for (let i = 0; i < A.data.length; i += 4) { const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])); if (d) { n++; if (d > max) max = d; } }
    return { pixels: A.width * A.height, differing: n, maxChannelDelta: max, size: [A.width, A.height] };
  }, [x.toString('base64'), y.toString('base64')]);
}
for (const k of ['a', 'b', 'c']) for (const r of [1, 2]) console.log(`view ${k}: run 0 against run ${r}`, JSON.stringify(await diff(shots[0][k], shots[r][k])));
console.log('sample against iso-again, run 0', JSON.stringify(await diff(shots[0].a, shots[0].c)));
await close();
