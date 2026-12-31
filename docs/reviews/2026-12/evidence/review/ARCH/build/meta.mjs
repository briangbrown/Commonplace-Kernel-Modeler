import fs from 'node:fs';
const meta = JSON.parse(fs.readFileSync(new URL('./meta.json', import.meta.url)));
const out = Object.values(meta.outputs).find((o) => o.inputs && Object.keys(o.inputs).length > 5);
const by = {}; let total = 0, files = 0;
for (const [f, v] of Object.entries(out.inputs)) {
    const m = f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/); const pkg = m ? m[1] : '(app)';
    (by[pkg] ||= { bytes: 0, files: 0 }); by[pkg].bytes += v.bytesInOutput; by[pkg].files++; total += v.bytesInOutput; files++;
}
console.log('output bytes', out.bytes, 'from', files, 'input files; inputs in metafile', Object.keys(meta.inputs).length);
for (const [k, v] of Object.entries(by).sort((a, b) => b[1].bytes - a[1].bytes)) console.log(k.padEnd(40), String(v.bytes).padStart(9), (100 * v.bytes / out.bytes).toFixed(1).padStart(5) + '%', String(v.files).padStart(5), 'files');
// kernel by top folder
const kd = {};
for (const [f, v] of Object.entries(out.inputs)) { const m = f.match(/@commonplace-technologies\/kernel\/(core\/[^/]+|[^/]+)/); if (m) { kd[m[1]] = (kd[m[1]] || 0) + v.bytesInOutput; } }
console.log('\nkernel by folder:'); for (const [k, v] of Object.entries(kd).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('  ', k.padEnd(28), String(v).padStart(9));
// three: which files
console.log('\nthree files:'); for (const [f, v] of Object.entries(out.inputs).filter(([f]) => /node_modules\/three\//.test(f)).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)) console.log('  ', f.replace(/.*node_modules\//, '').padEnd(56), String(v.bytesInOutput).padStart(9));
console.log('\nexports of the bundle:', out.exports);
