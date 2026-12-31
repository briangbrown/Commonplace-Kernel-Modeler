// D011 probe E: does today's reader (app.js at the reviewed commit) open a version 1 file written the way D011-2 proposes,
// with the two optional stamps? And how does it treat an archive? Run: node today-reader.mjs
import fs from 'node:fs';
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?sample' });
const out = await page.evaluate(async () => {
    const before = plumbline.stats();
    const d = JSON.parse(JSON.stringify(plumbline.serialize()));
    const strip = (p) => { p.mesh = { format: p.mesh.format, formatVersion: p.mesh.formatVersion, mesh: p.mesh.mesh }; };
    strip(d.root); d.defs.forEach(strip);
    d.requires = { kernel: '0.2.0' };
    d.generator = { product: 'plumbline', release: '0.1.0', commit: 'x', kernel: '0.2.0' };
    const text = JSON.stringify(d);
    const r = await plumbline.openText(text);
    await plumbline.idle();
    const after = plumbline.stats();
    // Save again from the reopened model, then draw nothing: does the kernel's save of a part carry `since`?
    const again = plumbline.serialize();
    return { opened: !!r, before, after, textBytes: text.length, resavedRootKeys: Object.keys(again.root.mesh), status: document.querySelector('#status')?.textContent };
});
const zipText = fs.readFileSync(new URL('./tiny.plumbline', import.meta.url)).toString('latin1');
const zip = await page.evaluate(async (t) => {
    const before = JSON.stringify(plumbline.stats());
    const r = await plumbline.openText(t);
    await plumbline.idle();
    return { opened: !!r, unchanged: JSON.stringify(plumbline.stats()) === before, status: document.querySelector('#status')?.textContent, startsWith: t.slice(0, 2) };
}, zipText);
console.log(JSON.stringify({ out, zip, errors }, null, 1));
await close();
