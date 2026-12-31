// Does memory come back when a document is replaced? 60 cycles of New then Open of a 200-group document
// (1.16 MB of JSON, 1,200 faces), one rendered frame after each. Undo keeps at most 48 steps (app.js:145).
// Sampled every 10 cycles after a forced GC: geometries three.js holds on the GPU (renderer.info.memory.geometries),
// JS heap, ArrayBuffer bytes, resident memory of the renderer and GPU processes.
//   node leak.mjs [doc=defs-200] [cycles=60]
import fs from 'node:fs';
import { open, saveJSON, sleep, myDescendants } from './lib.mjs';
const name = process.argv[2] || 'defs-200', cycles = +(process.argv[3] || 60);
const text = fs.readFileSync(new URL(`./out/doc-${name}.json`, import.meta.url), 'utf8');
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const s = await open({ query: '?empty', instrument: true });
const { page, cdp } = s; page.setDefaultTimeout(0);
await page.evaluate(helpers);
const rssOf = (type) => { for (const pid of myDescendants()) { try { const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); if (!cmd.includes(`--type=${type}`)) continue; return +fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+) kB/)[1] * 1024; } catch { /* gone */ } } return null; };
const sample = async (cycle) => {
    await cdp.send('HeapProfiler.collectGarbage'); await sleep(60); await cdp.send('HeapProfiler.collectGarbage');
    const h = await cdp.send('Runtime.getHeapUsage');
    const p = await page.evaluate(() => ({ geometries: __perf.renderer.info.memory.geometries, textures: __perf.renderer.info.memory.textures, undo: plumbline.history.undo.length, groups: plumbline.doc.insts.length, placements: __perf.placements.size }));
    return { cycle, ...p, jsHeap_MB: +(h.usedSize / 1e6).toFixed(1), arrayBuffers_MB: +(h.backingStorageSize / 1e6).toFixed(2), rendererRSS_MB: Math.round(rssOf('renderer') / 1e6), gpuRSS_MB: Math.round(rssOf('gpu-process') / 1e6) };
};
const rows = [];
await page.evaluate((t) => plumbline.openText(t), text); await page.evaluate(() => __h.frames(3));
rows.push(await sample(0));
for (let c = 1; c <= cycles; c++) {
    await page.evaluate(async (t) => { await plumbline.commands.new(); await __h.frames(2); await plumbline.openText(t); await __h.frames(2); }, text);
    if (c % 10 === 0) rows.push(await sample(c));
}
console.table(rows);
const a = rows[rows.length - 1], b = rows[Math.max(1, rows.length - 3)];
console.log('growth per cycle over the last 20 cycles: geometries', (a.geometries - b.geometries) / (a.cycle - b.cycle), ' jsHeap MB', ((a.jsHeap_MB - b.jsHeap_MB) / (a.cycle - b.cycle)).toFixed(2), ' arrayBuffers MB', ((a.arrayBuffers_MB - b.arrayBuffers_MB) / (a.cycle - b.cycle)).toFixed(3), ' renderer RSS MB', ((a.rendererRSS_MB - b.rendererRSS_MB) / (a.cycle - b.cycle)).toFixed(2), ' gpu RSS MB', ((a.gpuRSS_MB - b.gpuRSS_MB) / (a.cycle - b.cycle)).toFixed(2));
saveJSON(`leak-${name}.json`, rows);
await s.close();
