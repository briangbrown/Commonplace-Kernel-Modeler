// How long does lib.mjs's in-request brotli-11 compression of vendor.js take? (explains the invalid brotli rows of coldstart-net.json)
import fs from 'node:fs'; import zlib from 'node:zlib';
const b = fs.readFileSync(process.env.PLUMBLINE + '/vendor.js');
for (let i = 0; i < 2; i++) { const t = performance.now(); zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }); console.log('brotli-11 vendor.js ms', (performance.now() - t).toFixed(0)); }
