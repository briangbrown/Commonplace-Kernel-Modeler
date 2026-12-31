// CPU profiles of the app AS COMMITTED (true line numbers), via the DevTools Protocol Profiler.
//   node profile.mjs <doc name, e.g. root-1000> <infer|push|pushdrag|undo>
// infer    : Line tool, 150 real mouse moves across the model
// push     : ops.push of one top face, 6 times (root context; for defs/inst documents inside the first group)
// pushdrag : Push/Pull tool: click a face, 40 real mouse moves (each asks for a dry-run preview), Escape
// undo     : 6 x undo + 6 x redo of a push
import fs from 'node:fs';
import { open, saveJSON, sleep } from './lib.mjs';
const name = process.argv[2] || 'root-1000', what = process.argv[3] || 'infer';
const text = fs.readFileSync(new URL(`./out/doc-${name}.json`, import.meta.url), 'utf8');
// --readable: serve an unminified build of the same vendor entry (out/vendor.readable.js, built into scratch with the
// repo's esbuild) in place of vendor.js, so kernel and three.js functions keep their names. app.js stays as committed.
const readable = process.argv.includes('--readable');
const vendorText = fs.readFileSync(readable ? new URL('./out/vendor.readable.js', import.meta.url) : process.env.PLUMBLINE + '/vendor.js', 'utf8');
const vendor = vendorText.split('\n');
const modStarts = []; vendor.forEach((l, i) => { if (l.startsWith('// node_modules/')) modStarts.push([i + 1, l.slice(16)]); });
const moduleAt = (line) => { let lo = 0, hi = modStarts.length - 1, r = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (modStarts[m][0] <= line) { r = modStarts[m][1]; lo = m + 1; } else hi = m - 1; } return r; };
const pkgOf = (mod) => !mod ? '?' : mod.startsWith('@commonplace-technologies/kernel-step') ? 'kernel-step' : mod.startsWith('@commonplace-technologies/kernel/') ? 'kernel' : mod.startsWith('three/') ? 'three' : mod.split('/')[0];

const s = await open({ query: '?empty', instrument: false, extra: readable ? { '/vendor.js': vendorText } : {} });
const { page, cdp } = s; page.setDefaultTimeout(0);
await page.evaluate((t) => plumbline.openText(t), text);
await page.evaluate(() => { plumbline.setView('iso'); return plumbline.idle(); });
await sleep(300);
const box = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
const isRoot = name.startsWith('root');
const warm = async () => {   // run the action once unprofiled so the profile shows steady-state code, not first-use compilation
    if (what === 'infer') { await page.evaluate(() => plumbline.setTool('line')); for (let i = 0; i < 20; i++) await page.mouse.move(box.x + box.w * (0.2 + 0.03 * i), box.y + box.h * 0.5); }
};
const prep = await page.evaluate(async (isRoot) => {
    if (!isRoot) { plumbline.state.editInst = plumbline.doc.insts[0]; plumbline.syncView(); }
    const q = plumbline.ctx().part.q;
    const f = q.faceIds().find((id) => { const n = q.face(id)?.normal; return n && n[2] > 0.9; });
    const c = q.face(f).outline.map((v) => q.position(v)).reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
    const w = new plumbline.THREE.Vector3(...c).applyMatrix4(plumbline.ctx().matrix);
    const sc = plumbline.screenOf([w.x, w.y, w.z]);
    return { face: f, screen: sc };
}, isRoot);
if (what === 'push' || what === 'undo') await page.evaluate(async (f) => { await plumbline.ops.push(f, 0.1); await plumbline.undo(); await plumbline.redo(); }, prep.face);
if (what !== 'push' && what !== 'undo' && what !== 'pushdrag') await warm();
const vr = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left, y: b.top }; });
if (what === 'pushdrag') { await page.evaluate(() => plumbline.setTool('push')); await page.mouse.move(vr.x + prep.screen.x, vr.y + prep.screen.y); await page.mouse.click(vr.x + prep.screen.x, vr.y + prep.screen.y); await sleep(200); }

await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
await cdp.send('Profiler.start');
const t0 = Date.now(); let actions = 0, extra = {};
if (what === 'infer') {
    const n = 150; actions = n;
    for (let i = 0; i < n; i++) await page.mouse.move(box.x + box.w * (0.12 + 0.76 * i / (n - 1)), box.y + box.h * (0.25 + 0.5 * ((i * 7) % n) / (n - 1)));
} else if (what === 'push') {
    actions = 6;
    extra.times = await page.evaluate(async (f) => { const a = []; for (let i = 0; i < 6; i++) { const t = performance.now(); await plumbline.ops.push(f, i % 2 ? -0.1 : 0.1); a.push(+(performance.now() - t).toFixed(1)); } return a; }, prep.face);
} else if (what === 'undo') {
    actions = 12;
    extra.times = await page.evaluate(async () => { const a = []; for (let i = 0; i < 12; i++) { const t = performance.now(); if (i % 2) await plumbline.redo(); else await plumbline.undo(); a.push(+(performance.now() - t).toFixed(1)); } return a; });
} else if (what === 'pushdrag') {
    const n = 40; actions = n;
    for (let i = 0; i < n; i++) { await page.mouse.move(vr.x + prep.screen.x + 2, vr.y + prep.screen.y - 4 - i * 3); await sleep(16); }
    await page.evaluate(() => plumbline.idle());
    extra.status = await page.evaluate(() => document.querySelector('#status').textContent);
}
await page.evaluate(() => plumbline.idle());
const wall = Date.now() - t0;
const { profile } = await cdp.send('Profiler.stop');
if (what === 'pushdrag') await page.keyboard.press('Escape');

// aggregate
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
const self = new Map();   // node id -> microseconds
profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (profile.timeDeltas[i] || 0)));
const keyOf = (n) => { const f = n.callFrame, file = f.url ? f.url.split('/').pop().split('?')[0] : ''; return `${f.functionName || '(anonymous)'}|${file}|${f.lineNumber + 1}`; };
const fn = new Map(); let total = 0, idle = 0;
for (const n of profile.nodes) {
    const us = self.get(n.id) || 0; total += us;
    const nm = n.callFrame.functionName;
    if (nm === '(idle)' || nm === '(program)' || nm === '(root)') { idle += us; continue; }
    const k = keyOf(n); const e = fn.get(k) || { self: 0, total: 0 }; e.self += us; fn.set(k, e);
}
// inclusive time per function (each sample counted once per distinct function on its stack)
profile.samples.forEach((id, i) => {
    const dt = profile.timeDeltas[i] || 0, seen = new Set();
    for (let cur = id; cur !== undefined; cur = parent.get(cur)) { const n = byId.get(cur), nm = n.callFrame.functionName; if (nm === '(idle)' || nm === '(program)' || nm === '(root)') continue; const k = keyOf(n); if (!seen.has(k)) { seen.add(k); const e = fn.get(k) || { self: 0, total: 0 }; e.total += dt; fn.set(k, e); } }
});
const active = total - idle;
const describe = (k) => { const [name, file, line] = k.split('|'); const mod = file === 'vendor.js' ? moduleAt(+line) : null; return { name, file, line: +line, module: mod, pkg: file === 'vendor.js' ? pkgOf(mod) : file === 'app.js' ? 'app' : file ? file : name.startsWith('(') ? name : 'native' }; };
const rows = [...fn.entries()].map(([k, e]) => ({ ...describe(k), self_ms: e.self / 1000, total_ms: e.total / 1000 }));
const pkg = {}; for (const r of rows) pkg[r.pkg] = (pkg[r.pkg] || 0) + r.self_ms;
const byModule = {}; for (const r of rows) if (r.module) byModule[r.module.replace('@commonplace-technologies/', '')] = (byModule[r.module.replace('@commonplace-technologies/', '')] || 0) + r.self_ms;
const topModules = Object.entries(byModule).sort((a, b) => b[1] - a[1]).slice(0, 15);
const topSelf = rows.slice().sort((a, b) => b.self_ms - a.self_ms).slice(0, 30);
const topTotalApp = rows.filter((r) => r.pkg === 'app').sort((a, b) => b.total_ms - a.total_ms).slice(0, 25);
const fmt = (r) => `${(r.self_ms).toFixed(1).padStart(8)} ms ${(100 * r.self_ms / (active / 1000)).toFixed(1).padStart(5)}%  total ${(r.total_ms).toFixed(1).padStart(8)}  ${r.name}  [${r.pkg}${r.module ? ' ' + r.module.replace('@commonplace-technologies/', '') : ''} ${r.file}:${r.line}]`;
console.log(`\n=== ${name} ${what}: ${actions} actions, wall ${wall} ms, sampled ${(total / 1000).toFixed(0)} ms, active (not idle/program) ${(active / 1000).toFixed(0)} ms = ${(active / 1000 / actions).toFixed(1)} ms per action`, JSON.stringify(extra));
console.log('self time by package:', Object.entries(pkg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)} ms (${(100 * v / (active / 1000)).toFixed(0)}%)`).join(', '));
if (topModules.length) console.log('self time by module:', topModules.map(([k, v]) => `${k} ${v.toFixed(0)} ms (${(100 * v / (active / 1000)).toFixed(0)}%)`).join('; '));
console.log('top self time:'); for (const r of topSelf) console.log(fmt(r));
console.log('vendor functions by inclusive time:'); for (const r of rows.filter((r) => r.file === 'vendor.js').sort((a, b) => b.total_ms - a.total_ms).slice(0, 28)) console.log(fmt(r));
console.log('app.js functions by inclusive time:'); for (const r of topTotalApp) console.log(fmt(r));
saveJSON(`profile-${name}-${what}${readable ? '-readable' : ''}.json`, { name, what, actions, wall_ms: wall, sampled_ms: total / 1000, active_ms: active / 1000, extra, selfByPackage_ms: pkg, selfByModule_ms: Object.fromEntries(topModules), topSelf, topTotalApp, topTotalVendor: rows.filter((r) => r.file === 'vendor.js').sort((a, b) => b.total_ms - a.total_ms).slice(0, 40) });
fs.writeFileSync(new URL(`./out/profile-${name}-${what}${readable ? '-readable' : ''}.cpuprofile`, import.meta.url), JSON.stringify(profile));
await s.close();
