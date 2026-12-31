import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright')
const root = path.join(import.meta.dirname, 'root')
const s = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)) })
await new Promise((r) => s.listen(0, '127.0.0.1', r))
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction('window.ready')
const R = 40 // radius of the three slabs
const run = async (...a) => console.log(JSON.stringify(await p.evaluate((x) => count(...x), a)))
for (const d of [170, 300, 1000, 6200]) { await run('perspective', d, 0.05, 1e5); await run('perspective', d, 0.05, 1e5, 35, true); await run('perspective', d, (d - R) / 2, 1e5); await run('parallel', d, d - 1500, d + 1500) }
for (const d of [30, 60, 100]) await run('perspective', d, 0.1, 1e5)
for (const d of [100]) await run('parallel', d + 5000, 0, 10000 + d)
console.log(JSON.stringify(await p.evaluate(() => line())))
await b.close(); s.close()
