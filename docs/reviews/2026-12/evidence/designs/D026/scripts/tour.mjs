import fs from 'node:fs'; import zlib from 'node:zlib'
import { open } from './browser.mjs'
const FT = 0.3048, P = (x, y, z) => [x*FT, y*FT, z*FT]
const { page, ctx, base, errors, at, click, move, idle, close } = await open({ query: '?sample' })
const s = () => page.evaluate(() => ({ st: plumbline.stats(), cam: plumbline.camera(), tool: plumbline.state.tool, edit: plumbline.state.editInst?.id ?? plumbline.state.editInst ?? null, defs: plumbline.doc.defs.size }))
const out = {}
out.start = await s()
await page.screenshot({ path: '../out/sample.png' })
await (await page.$('canvas')).screenshot({ path: '../out/canvas.png' })
await page.screenshot({ path: '../out/sample.jpg', type: 'jpeg', quality: 80 })
// 1 turn
const b = await page.evaluate(() => { const r = document.querySelector('#view').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 } })
await page.mouse.move(b.x, b.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(b.x + 90, b.y, { steps: 8 }); await page.mouse.up({ button: 'right' }); out.turn = (await s()).cam
// 2 rectangle on the ground
await page.keyboard.press('r'); 
const c1 = P(21, -4, 0), c2 = P(27, 2, 0)
out.c1 = await at(c1); out.c2 = await at(c2)
await click(c1); await move(c2); await click(c2); await idle(); out.rect = await s()
// 3 push it up
await page.keyboard.press('p'); await click(P(24, -1, 0)); await move(P(24, -1, 3)); const q = await at(P(24,-1,0)); await page.mouse.move(q.x, q.y - 60, { steps: 5 }); await page.mouse.click(q.x, q.y - 60); await idle(); out.push = await s()
// 4 exact
await page.keyboard.type("4'"); await page.keyboard.press('Enter'); await idle(); out.exact = await s()
// 5 enter a post
await page.keyboard.press(' '); const post = P(11.5, -4.5, 3); const pp = await at(post); await page.mouse.dblclick(pp.x, pp.y); await idle(); out.enter = await s()
await page.screenshot({ path: '../out/enter.png' })
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await idle(); out.leave = await s()
await page.keyboard.press('Control+z'); await idle(); out.undo = await s()
// keys
await page.evaluate(() => { window.__k = []; addEventListener('keydown', (e) => window.__k.push([e.key, e.code, e.shiftKey, e.cancelable]), true) })
await page.keyboard.press('Shift+Slash'); await page.keyboard.press('F1'); await page.keyboard.press('Slash')
out.keys = await page.evaluate(() => ({ k: window.__k, typing: plumbline.state.typing }))
out.errors = errors
console.log(JSON.stringify(out, null, 1))
for (const f of ['sample.png','canvas.png','sample.jpg']) console.log(f, fs.statSync('../out/'+f).size)
await close()
