// Payload sizes: raw, gzip (level 9 and level 6), brotli (quality 11 and quality 5) of every served file.
import fs from 'node:fs';
import zlib from 'node:zlib';
const REPO = process.env.PLUMBLINE;
const files = ['index.html', 'app.js', 'vendor.js', 'vendor.js.LEGAL.txt', '_headers'];
const rows = [];
let tot = { raw: 0, gz9: 0, gz6: 0, br11: 0, br5: 0 };
for (const f of files) {
    const buf = fs.readFileSync(`${REPO}/${f}`);
    const gz9 = zlib.gzipSync(buf, { level: 9 }).length;
    const gz6 = zlib.gzipSync(buf, { level: 6 }).length;
    const br11 = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length;
    const br5 = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length;
    rows.push({ file: f, raw: buf.length, gz9, gz6, br11, br5 });
    if (f !== '_headers') for (const k of Object.keys(tot)) tot[k] += ({ raw: buf.length, gz9, gz6, br11, br5 })[k];
}
rows.push({ file: 'TOTAL served (excl. _headers)', ...tot });
// also: are dist/ copies byte-identical to the root copies?
for (const f of files) {
    const a = fs.readFileSync(`${REPO}/${f}`), b = fs.existsSync(`${REPO}/dist/${f}`) ? fs.readFileSync(`${REPO}/dist/${f}`) : null;
    rows.find((r) => r.file === f).distIdentical = b ? a.equals(b) : 'missing';
}
console.table(rows);
fs.writeFileSync('out/payload.json', JSON.stringify(rows, null, 1));
