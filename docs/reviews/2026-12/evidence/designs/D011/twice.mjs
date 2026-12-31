// D011 probe D: are two writes of one unchanged document byte-identical? Run: node twice.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
// measure.mjs mints random ids, so compare the deflate of fixed bytes across two processes instead.
const src = fs.readFileSync(new URL('./house.plumbline', import.meta.url));
const code = `const b=require('fs').readFileSync(process.argv[1]);(async()=>{const s=new CompressionStream('deflate-raw');const w=s.writable.getWriter();w.write(b);w.close();const o=Buffer.from(await new Response(s.readable).arrayBuffer());console.log(require('crypto').createHash('sha256').update(o).digest('hex'), o.length)})()`;
const a = execFileSync('node', ['-e', code, new URL('./probe-kernel.mjs', import.meta.url).pathname]).toString().trim();
const b = execFileSync('node', ['-e', code, new URL('./probe-kernel.mjs', import.meta.url).pathname]).toString().trim();
console.log(JSON.stringify({ sameDeflateInTwoProcesses: a === b, a, archiveSha: crypto.createHash('sha256').update(src).digest('hex').slice(0, 16) }));
