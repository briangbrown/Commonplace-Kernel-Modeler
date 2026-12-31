// Composition of vendor.js by package, from the esbuild metafile (bytesInOutput = minified bytes contributed).
import fs from 'node:fs';
const meta = JSON.parse(fs.readFileSync('out/meta.json', 'utf8'));
const out = Object.values(meta.outputs).find((o) => o.inputs && Object.keys(o.inputs).length > 10);
const total = out.bytes;
const pkgOf = (p) => {
    const m = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/g);
    if (!m) return '(app entry)';
    return m[m.length - 1].replace('node_modules/', '');
};
const byPkg = new Map(), mods = [];
let sum = 0;
for (const [p, v] of Object.entries(out.inputs)) {
    const k = pkgOf(p);
    byPkg.set(k, (byPkg.get(k) || 0) + v.bytesInOutput);
    mods.push({ p, bytes: v.bytesInOutput, pkg: k });
    sum += v.bytesInOutput;
}
console.log('output bytes', total, 'sum of inputs', sum, 'modules in output', mods.length, 'inputs considered', Object.keys(meta.inputs).length);
console.log('\nBY PACKAGE');
for (const [k, v] of [...byPkg].sort((a, b) => b[1] - a[1])) console.log(k.padEnd(48), String(v).padStart(9), (100 * v / total).toFixed(1).padStart(6) + '%');
// kernel sub-areas
const area = new Map();
for (const m of mods) {
    if (m.pkg !== '@commonplace-technologies/kernel') continue;
    const rel = m.p.split('@commonplace-technologies/kernel/')[1];
    const parts = rel.split('/');
    const key = parts.length > 2 ? parts.slice(0, 2).join('/') : parts[0];
    area.set(key, (area.get(key) || 0) + m.bytes);
}
console.log('\nKERNEL BY FOLDER (top 30)');
for (const [k, v] of [...area].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(k.padEnd(48), String(v).padStart(9), (100 * v / total).toFixed(1).padStart(6) + '%');
const three = new Map();
for (const m of mods) {
    if (m.pkg !== 'three') continue;
    const rel = m.p.split('node_modules/three/')[1];
    three.set(rel, (three.get(rel) || 0) + m.bytes);
}
console.log('\nTHREE FILES');
for (const [k, v] of [...three].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(k.padEnd(60), String(v).padStart(9), (100 * v / total).toFixed(1).padStart(6) + '%');
console.log('\nLARGEST 40 MODULES');
for (const m of mods.sort((a, b) => b.bytes - a.bytes).slice(0, 40)) console.log(m.p.replace(/^node_modules\//, '').padEnd(100), String(m.bytes).padStart(8), (100 * m.bytes / total).toFixed(2).padStart(6) + '%');
console.log('\nmodules with zero bytes in output (tree-shaken away):', Object.keys(meta.inputs).length - mods.filter((m) => m.bytes > 0).length);
fs.writeFileSync('out/meta-summary.json', JSON.stringify({ total, byPkg: [...byPkg], area: [...area], top: mods.slice(0, 60) }, null, 1));
