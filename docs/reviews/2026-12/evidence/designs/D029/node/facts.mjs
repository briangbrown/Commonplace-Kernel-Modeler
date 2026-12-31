// Node facts the design relies on. Run: node facts.mjs
import { Worker } from 'node:worker_threads';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
console.log('node', process.version);
// 1. Does a Blob survive structuredClone in Node?
try { const b = structuredClone(new Blob(['abc'])); console.log('structuredClone(Blob):', b?.constructor?.name, b.size, typeof b.text === 'function' ? await b.text() : 'no text()'); }
catch (e) { console.log('structuredClone(Blob) fails:', e.name, e.message); }
console.log('structuredClone(Uint8Array):', structuredClone(new Uint8Array([1, 2])).length);
// 2. A worker thread can be stopped inside an endless loop, and can be given a memory limit.
const loop = new Worker('while (true) {}', { eval: true });
await new Promise((r) => setTimeout(r, 200));
let t = performance.now(); await loop.terminate(); console.log('terminate an endless loop: ms', (performance.now() - t).toFixed(1));
const guard = setInterval(() => { if (process.memoryUsage().rss > 1.5e9) { console.log('memory limit NOT held: stopped by the guard at 1.5 GB'); process.exit(1); } }, 50);
const hog = new Worker('const a = []; while (true) a.push(new Array(1000).fill(1));', { eval: true, resourceLimits: { maxOldGenerationSizeMb: 64 } });
t = performance.now();
console.log('memory limit 64 MB:', await new Promise((r) => { hog.on('error', (e) => r(e.code)); hog.on('exit', (c) => r('exit ' + c)); }), (performance.now() - t).toFixed(0) + ' ms');
clearInterval(guard);
// 3. Does Node's permission model stop the network?
const server = http.createServer((q, s) => s.end('reached')); await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const { spawn } = await import('node:child_process');
const run = (args) => new Promise((r) => { const p = spawn(process.execPath, args); let o = ''; p.stdout.on('data', (d) => o += d); p.stderr.on('data', (d) => o += d); p.on('close', (c) => r(`exit ${c}: ${o.trim().split('\n')[0].slice(0, 160)}`)); });
console.log('--permission, network:', await run(['--permission', '-e', `fetch('${url}').then((r) => r.text()).then(console.log)`]));
console.log('--permission, file:', await run(['--permission', '-e', `console.log(require('fs').readFileSync('/etc/hostname','utf8').length)`]));
server.close();
// 4. Does Node strip types inside node_modules?
fs.mkdirSync('node_modules/typed', { recursive: true });
fs.writeFileSync('node_modules/typed/package.json', '{"name":"typed","type":"module","exports":"./index.ts"}');
fs.writeFileSync('node_modules/typed/index.ts', 'export const a: number = 1\n');
fs.writeFileSync('use.mjs', "import { a } from 'typed'; console.log(a)\n");
fs.writeFileSync('own.ts', 'const a: number = 1; console.log("own file", a)\n');
console.log('typed file of our own:', await run(['own.ts']));
console.log('typed file in node_modules:', (await run(['use.mjs'])).slice(0, 60), (spawnSync(process.execPath, ['use.mjs'], { encoding: 'utf8' }).stderr.match(/ERR_[A-Z_]+/) || [''])[0]);
