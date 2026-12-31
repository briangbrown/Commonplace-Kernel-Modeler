// PERF-16: does a public call release the chain of old display records?
// usage: node --expose-gc leak.mjs <variant>   variants: keep (one tessellation), none (no frames), renew (a new tessellation every 25 edits)
import { K, FT, rect } from '../D003/k.mjs';
await K.loadKernel();
const variant = process.argv[2];
const opts = { curvature: false, faceDebug: false };
const model = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
const q = K.query(model);
const boxes = [];
for (let i = 0; i < 100; i++) {
  const x = (i % 10) * 6, y = Math.floor(i / 10) * 6;
  const r = await K.draw.cuboid(model, { base: { kind: 'rectangle', corners: rect(x, y, x + 4, y + 4) }, height: 4 * FT });
  boxes.push(r.created.faces);
}
let tess = K.tessellate(model);
if (variant !== 'none') tess.frame(opts);
const top = (i) => boxes[i].find((id) => { const f = q.face(id); return f && f.normal && f.normal[2] > 0.9; });
const tops = boxes.map((_, i) => top(i));
const heap = () => { global.gc(); global.gc(); return process.memoryUsage().heapUsed; };
const edit = async (k) => {
  const r = await K.offset(model, { mode: 'push', faceIds: [tops[k % 100]], distance: (k % 2 ? -0.25 : 0.25) * FT });
  if (!r.ok) throw new Error(r.error.code);
  if (variant === 'renew' && k % 25 === 24) tess = K.tessellate(model);
  if (variant !== 'none') tess.frame(opts);
};
for (let k = 0; k < 100; k++) await edit(k);          // fill the history first
const marks = [heap()];
for (let block = 0; block < 4; block++) { for (let k = 0; k < 100; k++) await edit(100 + block * 100 + k); marks.push(heap()); }
console.log(variant.padEnd(6), 'growth per edit, KB, in four blocks of 100 edits:', marks.slice(1).map((m, i) => ((m - marks[i]) / 100 / 1024).toFixed(1)).join(', '), '| faces', q.counts().faceCount);
