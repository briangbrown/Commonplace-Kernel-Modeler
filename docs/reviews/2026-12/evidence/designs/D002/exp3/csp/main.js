// Under the page's policy: does the order of "switch code generation off" and "evaluate the kernel module" decide whether the policy is tripped?
const mode = new URLSearchParams(location.search).get('mode') || 'none'
try {
  const z = await import('./zod-SWXUXKJR.js')
  if (mode === 'before') z.config({ jitless: true })
  const K = await import('./kernel-JAEKBECK.js')
  if (mode === 'after') z.config({ jitless: true })
  await K.loadKernel({ writer: 'probe' })
  const m = new K.Model()
  const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]] })
  const p = await K.offset(m, { mode: 'push', faceIds: [...r.created.faces], distance: 2 })
  window.done = { ok: r.ok && p.ok, faces: K.query(m).counts().faceCount }
} catch (e) { window.done = { error: String(e) } }
