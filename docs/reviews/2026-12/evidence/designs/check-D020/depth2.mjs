import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright')
const root = path.join(import.meta.dirname, 'root')
const s = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)) })
await new Promise((r) => s.listen(0, '127.0.0.1', r))
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction('window.ready')
const R = 40, L = Math.hypot(0.3, 0.8)
const run = async (...a) => console.log(JSON.stringify(await p.evaluate((x) => count(...x), a)))
const dzOf = (d, h) => -L * (h / d) / Math.sqrt(1 - (h / d) ** 2)
console.log('slanted: half of the nearer of box and ground below the eye')
for (const d of [170, 300, 1000, 6200]) { const h = d * 0.5 / Math.hypot(L, 0.5); await run('perspective', d, Math.min(d - R, h) / 2, 1e5) }
console.log('low eye: floor of the test with near at half the distance to the box, then with the ground rule, then today')
for (const [d, h] of [[170, 10], [300, 10], [170, 5], [300, 5]]) { const z = dzOf(d, h); await run('perspective', d, (d - R) / 2, 1e5, 35, false, z); await run('perspective', d, h / 2, 1e5, 35, false, z); await run('perspective', d, 0.05, 1e5, 35, false, z) }
await b.close(); s.close()
