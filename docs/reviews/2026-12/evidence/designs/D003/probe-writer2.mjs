// What happens when loadKernel is called more than once in one process, with the same or another writer?
import { K, rect } from './k.mjs';
const draw = async (m, x) => {
  const r = await K.draw.rectangle(m, { corners: rect(x, 0, x + 1, 1) });
  if (!r.ok) throw new Error(r.error.code);
  return { faces: r.created.faces, vertices: r.created.vertices.slice(0, 2) };
};
const out = [];
const step = async (label, fn) => { try { out.push([label, await fn()]); } catch (e) { out.push([label, 'THREW ' + e.name + ': ' + String(e.message).slice(0, 110)]); } };
const a = new K.Model();
await step('load ana', () => K.loadKernel({ writer: 'ana' }));
await step('draw 1 in A', () => draw(a, 0));
await step('load bob', () => K.loadKernel({ writer: 'bob' }));
await step('draw 2 in A', () => draw(a, 2));
const b = new K.Model();
await step('draw 1 in B', () => draw(b, 0));
await step('load ana again', () => K.loadKernel({ writer: 'ana' }));
await step('draw 3 in A', () => draw(a, 4));
await step('draw 2 in B', () => draw(b, 2));
await step('load with no writer', () => K.loadKernel());
await step('draw 4 in A', () => draw(a, 6));
for (const [l, v] of out) console.log(l.padEnd(22), JSON.stringify(v));
const ids = K.query(a).faceIds().concat(K.query(a).vertexIds());
console.log('ids in A', ids.length, 'distinct', new Set(ids).size);
console.log('validate A', JSON.stringify(K.validate(a).ok));
