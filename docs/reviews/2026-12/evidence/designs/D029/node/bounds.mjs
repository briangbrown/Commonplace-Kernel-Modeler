// Does the kernel's bounds query cover a face that bulges past its edges?   Run: NODE_OPTIONS= node bounds.mjs
import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
const dir = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel';
const e = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))).exports['.']; const file = typeof e === 'string' ? e : (e.import?.default ?? e.import ?? e.default);
const K = await import(pathToFileURL(path.join(dir, file)).href); if (K.loadKernel) await K.loadKernel();
const box = (m) => { const b = K.query(m).bounds(); return b && [b.min, b.max].map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]).map((n) => +n.toFixed(4)).join(' ')).join('  to  '); };
async function turned(name, expect, draw) {
  const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 50 }) });
  for (const r of await draw(m)) if (!r.ok) { console.log(name, 'draw refused', JSON.stringify(r.error ?? r).slice(0, 200)); return; }
  const face = K.query(m).faceIds()[0]; const r = await K.revolve(m, { profile: { faceId: face, kind: 'face' }, axis: { from: [0, 0, 0], to: [0, 0, 1] }, degrees: 360 });
  if (!r.ok) { console.log(name, 'revolve refused', JSON.stringify(r.error ?? r).slice(0, 300)); return; }
  const q = K.query(m); const v = q.massProperties(); console.log(name.padEnd(30), 'faces', q.counts().faceCount, '| bounds', box(m), '| true', expect, '| volume', JSON.stringify(v?.volume ?? v?.total?.volume));
}
// a half dome of radius 2: quarter arc from (2,0,0) to (0,0,2)
await turned('dome, radius 2', '-2 -2 0  to  2 2 2', async (m) => [await K.draw.arcTwoPoint(m, { start: [2, 0, 0], end: [0, 0, 2], bulge: [Math.SQRT2, 0, Math.SQRT2] }), await K.draw.line(m, { points: [[0, 0, 2], [0, 0, 0], [2, 0, 0]] })]);
// a barrel: arc from (1,0,0) to (1,0,2) bulging to x = 1.5 at mid height; no edge runs round its widest part
await turned('barrel, widest 1.5', '-1.5 -1.5 0  to  1.5 1.5 2', async (m) => [await K.draw.arcTwoPoint(m, { start: [1, 0, 0], end: [1, 0, 2], bulge: [1.5, 0, 1] }), await K.draw.line(m, { points: [[1, 0, 2], [0, 0, 2], [0, 0, 0], [1, 0, 0]] })]);
