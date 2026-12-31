// How well do generated descriptions tell the faces and edges of the sample apart, and how many steps does a walk take?
import { open } from './browser.mjs'
const s = await open({ query: '?sample' })
const out = await s.page.evaluate(() => {
  const P = window.plumbline, doc = P.doc
  const parts = [['root', doc.root], ...[...doc.defs.values()].map((d) => [d.name, d.part])]
  const mm = (v) => Math.round(v * 1000)
  const facing = (n) => { const a = n.map(Math.abs), i = a.indexOf(Math.max(...a)); return a[i] > 0.9999 ? ['+x', '-x', '+y', '-y', '+z', '-z'][i * 2 + (n[i] < 0 ? 1 : 0)] : 'sloped' }
  const res = []
  for (const [name, part] of parts) {
    const q = part.q, faces = [], edges = []
    const ids = q.bodies().flatMap((b) => b.faceIds)
    const all = [...new Set(ids.length ? ids : [])]
    for (const id of all) {
      const f = q.face(id)
      const pts = [...new Set((f.edgeIds || []).flatMap((e) => (q.edge(e)?.vertexIds || [])))].map((v) => { const x = q.vertex?.(v); return x?.position || x?.point || x }).filter(Boolean)
      const arr = pts.map((p) => Array.isArray(p) ? p : [p.x, p.y, p.z])
      const lo = [0, 1, 2].map((i) => Math.min(...arr.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...arr.map((p) => p[i])))
      const n = f.normal || f.plane?.normal
      const nn = n ? (Array.isArray(n) ? n : [n.x, n.y, n.z]) : null
      faces.push({ kind: f.flat ? 'flat' : f.surface, face: nn ? facing(nn) : '?', size: lo.map((l, i) => mm(hi[i] - l)).join('x'), at: lo.map((l, i) => mm((l + hi[i]) / 2)).join(',') })
    }
    const uniq = (k) => { const m = new Map(); for (const f of faces) m.set(k(f), (m.get(k(f)) || 0) + 1); return faces.filter((f) => m.get(k(f)) === 1).length }
    res.push({ name, faces: faces.length, byFacing: uniq((f) => f.kind + f.face), bySize: uniq((f) => f.kind + f.face + f.size), byPlace: uniq((f) => f.kind + f.face + f.size + f.at), ex: faces.slice(0, 2), keys: all.length ? Object.keys(q.face(all[0])) : [], ek: all.length ? Object.keys(q.edge(q.face(all[0]).edgeIds[0])) : [] })
  }
  return res
})
console.log(JSON.stringify(out, null, 1))
// forced colors: page and canvas
const shot = async () => s.page.evaluate(() => { const c = document.querySelector('#view canvas'); const g = c.getContext('webgl2'); return [c.width, c.height] })
const before = await s.page.locator('#view canvas').screenshot()
await s.page.emulateMedia({ forcedColors: 'active' })
await s.page.waitForTimeout(300)
const after = await s.page.locator('#view canvas').screenshot()
console.log('canvas identical under forced colors', before.equals(after), before.length, await shot())
const css = await s.page.evaluate(() => {
  const st = document.createElement('style')
  st.textContent = `@media (forced-colors: active){ .tool.on{background:SelectedItem;color:SelectedItemText;border-color:SelectedItem;forced-color-adjust:none} .sw{forced-color-adjust:none} }`
  document.head.append(st)
  const g = (sel) => { const e = document.querySelector(sel), c = getComputedStyle(e); return [sel, c.backgroundColor, c.borderColor, c.color] }
  return [g('.tool.on'), g('.tool:not(.on)'), ...[...document.querySelectorAll('.sw')].slice(0, 3).map((e) => getComputedStyle(e).backgroundColor), g('body')]
})
console.log(JSON.stringify(css))
await s.close()
