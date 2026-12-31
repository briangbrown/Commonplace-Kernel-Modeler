// How many bytes one face takes in an answer: as D029's row with a full reference, and as one line with a short name.
import { open } from './browser.mjs';
const s = await open({ query: '?sample' });
const parts = await s.page.evaluate(() => {
  const doc = window.plumbline.doc, xyz = (p) => Array.isArray(p) ? p : [p.x, p.y, p.z];
  return [['root', doc.root], ...[...doc.defs.values()].map((d) => [d.name, d.part])].map(([name, part]) => {
    const q = part.q, pos = (v) => { if (v == null) return null; if (typeof v !== 'string' && typeof v !== 'number') return xyz(v); const r = q.vertex?.(v) ?? q.vertexPosition?.(v); return r ? xyz(r.position ?? r.point ?? r) : null; };
    const owner = new Map(); const ids = [...new Set(q.bodies().flatMap((b) => b.faceIds))]; for (const id of ids) for (const e of q.face(id).edgeIds) owner.set(e, [...(owner.get(e) ?? []), id]);
    return { name, faces: ids.map((id) => { const f = q.face(id), pts = f.edgeIds.flatMap((e) => { const x = q.edge(e); return [pos(x.start), pos(x.end)].filter(Boolean); }); const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]))); return { id, normal: xyz(f.normal), size: lo.map((l, i) => hi[i] - l), middle: lo.map((l, i) => (l + hi[i]) / 2), next: [...new Set(f.edgeIds.flatMap((e) => owner.get(e)))].filter((x) => x !== id) }; }) };
  });
});
await s.close();
const id20 = 'k3m9x2q7v4b8n5t1w6cz'; const r = (v) => Math.round(v * 1000) / 1000; const m = (v) => v.toFixed(3) + ' m'; const n = Buffer.byteLength;
const name = (v) => { const i = v.map(Math.abs).findIndex((a) => a > 0.9999); return i < 0 ? 'facing ' + v.map(r).join(', ') : 'facing ' + (i === 2 ? (v[2] > 0 ? 'up' : 'down') : (v[i] > 0 ? '+' : '-') + 'XY'[i]); };
let count = 0, full = 0, line = 0; const handle = new Map(); let sampleLine, sampleFull;
for (const p of parts) for (const f of p.faces) handle.set(p.name + f.id, 'f' + (handle.size + 1));
for (const p of parts) for (const f of p.faces) { count++;
  const ref = (id) => ({ definition: id20, kind: 'face', id: (id + 'aaaaaaaaaaaaaaaaaaaa').slice(0, 20), version: id20 });
  const a = JSON.stringify({ ref: ref(f.id), normal: f.normal.map(r), size: f.size.map(r), middle: f.middle.map(r), neighbors: f.next.map((x) => ref(x)) });
  const flat = f.size.filter((v) => v > 1e-6); const b = `${handle.get(p.name + f.id)} Face, ${name(f.normal)}, ${flat.map(m).join(' by ')}, middle at ${f.middle.map(m).join(', ')}; beside ${f.next.map((x) => handle.get(p.name + x)).join(' ')}`;
  full += n(a) + 1; line += n(b) + 1; sampleLine ??= b; sampleFull ??= a; }
console.log('faces', count, '| bytes a face: full references', (full / count).toFixed(0), ', one line with short names', (line / count).toFixed(0)); console.log(sampleLine); console.log(sampleFull.slice(0, 260) + ' …');
console.log('lines in 16 KB:', Math.floor(16384 / (line / count)), '| full rows in 16 KB:', Math.floor(16384 / (full / count)));
