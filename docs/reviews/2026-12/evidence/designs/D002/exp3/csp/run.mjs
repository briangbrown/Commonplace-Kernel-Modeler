// Serve the folder with the repository's policy header, open the page in headless Chromium once per mode, and count policy violations.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(process.env.PLUMBLINE + '/')
const { chromium } = require('playwright')
const headers = fs.readFileSync(process.env.PLUMBLINE + '/_headers', 'utf8')
const csp = headers.match(/Content-Security-Policy:\s*(.*)/)[1].trim()
const types = { '.html': 'text/html', '.js': 'text/javascript' }
const root = path.dirname(new URL(import.meta.url).pathname)
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'))
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404).end(); return }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Content-Security-Policy': csp })
  fs.createReadStream(f).pipe(res)
}).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const port = server.address().port
console.log('policy:', csp.slice(0, 60) + '...')
const browser = await chromium.launch()
for (const mode of ['none', 'after', 'before']) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`http://127.0.0.1:${port}/?mode=${mode}`)
  await page.waitForFunction(() => window.done, null, { timeout: 60000 })
  const out = await page.evaluate(() => ({ done: window.done, violations: window.violations }))
  console.log(mode.padEnd(7), JSON.stringify(out.done), 'violations:', out.violations.length, JSON.stringify(out.violations), errors.length ? 'page errors: ' + errors.join('; ') : '')
  await page.close()
}
await browser.close()
server.close()
