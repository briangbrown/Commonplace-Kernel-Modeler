// Descriptions of faces and edges in the sample: which facts tell them apart. Then the 3D view under forced colors.
import { open } from './browser.mjs'
const s = await open({ query: '?sample' })
const out = await s.page.evaluate(() => {
  const P = window.plumbline, doc = P.doc
  const parts = [['root', doc.root], ...[...doc.defs.values()].map((d) => [d.name, d.part])]
  const mm = (v) => Math.round(v * 1000), xyz = (p) => Array.isArray(p) ? p : [p.x, p.y, p.z]
  const dir = (n) => { const a = n.map(Math.abs), i = a.indexOf(Math.max(...a)); return a[i] > 0.9999 ? i * 2 + (n[i] < 0 ? 1 : 0) : 'sloped' }
  const box = (pts) => { const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]))); return { size: lo.map((l, i) => mm(hi[i] - l)).join('x'), at: lo.map((l, i) => mm((l + hi[i]) / 2)).join(',') } }
  const tally = (list, k) => { const m = new Map(); for (const f of list) m.set(k(f), (m.get(k(f)) || 0) + 1); return list.filter((f) => m.get(k(f)) === 1).length }
  const res = [], sample = doc.root.q.edge(doc.root.q.face(doc.root.q.bodies()[0].faceIds[0]).edgeIds[0])
  for (const [name, part] of parts) {
    const q = part.q, faces = [], edges = new Map()
    const pos = (v) => { if (v == null) return null; if (typeof v !== 'string' && typeof v !== 'number') return xyz(v); const r = q.vertex?.(v) ?? q.vertexPosition?.(v); return r ? xyz(r.position ?? r.point ?? r) : null }
    for (const id of new Set(q.bodies().flatMap((b) => b.faceIds))) {
      const f = q.face(id), pts = []
      for (const e of f.edgeIds) { const x = q.edge(e), a = pos(x.start), b = pos(x.end); if (a) pts.push(a); if (b) pts.push(b); if (a && b) edges.set(e, { dir: String(dir([0, 1, 2].map((i) => (b[i] - a[i]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])))).replace(/[135]/, (d) => d - 1), ...box([a, b]) }) }
      faces.push({ facing: dir(xyz(f.normal)), ...box(pts) })
    }
    const E = [...edges.values()]
    res.push([name, 'faces', faces.length, 'facing', tally(faces, (f) => f.facing), '+size', tally(faces, (f) => f.facing + '|' + f.size), '+place', tally(faces, (f) => f.facing + '|' + f.size + '|' + f.at), 'edges', E.length, 'dir+length', tally(E, (e) => e.dir + e.size), '+place', tally(E, (e) => e.dir + e.size + e.at)].join(' '))
  }
  return { sample, res }
})
console.log(JSON.stringify(out.sample)); console.log(out.res.join('\n'))
const diff = async (a, b) => s.page.evaluate(async ([x, y]) => {
  const px = async (u) => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(u), (c) => c.charCodeAt(0))], { type: 'image/png' })); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return [c.getImageData(0, 0, i.width, i.height).data, i.width] }
  const [p, w] = await px(x), [q] = await px(y); let n = 0, box = [1e9, 1e9, -1, -1]
  for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) { n++; const X = (i / 4) % w, Y = Math.floor(i / 4 / w); box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)] }
  return { differing: n, of: p.length / 4, box }
}, [a.toString('base64'), b.toString('base64')])
const v = s.page.locator('#view canvas')
const a = await v.screenshot(), b = await v.screenshot()
await s.page.emulateMedia({ forcedColors: 'active' }); await s.page.waitForTimeout(400)
const c = await v.screenshot()
console.log('two shots, no change', JSON.stringify(await diff(a, b)), '| forced colors', JSON.stringify(await diff(b, c)))
await s.close()
