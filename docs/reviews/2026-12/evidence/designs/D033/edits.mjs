// Shared by D033's probes: D032's base model of six solids and its random edits, chosen on any given state.
import { K, newModel, must, save, open, stored, box, push, rect, facts } from '../D032/lib.mjs';
import { bodies } from '../D032/lib-exchange.mjs';
export { K, open, save, stored, facts, bodies };
export function seeded(n) { let s = n; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; }
export async function baseModel() {
  const m0 = newModel();
  await box(m0, 0, 0, 0, 4, 3, 2.5); await box(m0, 6, 0, 0, 3, 3, 2.5); await box(m0, 11, 0, 0, 2, 2, 3); await box(m0, 15, 0, 0, 3, 2, 2.5); await box(m0, 20, 0, 0, 2, 2, 2.5);
  const r = await rect(m0, [[0.5, 0, 0.8], [1.3, 0, 0.8], [1.3, 0, 1.6], [0.5, 0, 1.6]]); await push(m0, r.created.faces[0], -0.2);
  const c = must(await K.draw.circle(m0, { center: [7.5, 1.5, 2.5], radius: 0.6, normal: [0, 0, 1] }), 'circle'); await push(m0, c.created.faces[0], -0.4);
  const d = must(await K.draw.circle(m0, { center: [26, 1, 0], radius: 1, normal: [0, 0, 1] }), 'circle'); await push(m0, d.created.faces[0], 2.5);
  return stored(save(m0));
}
const flat = (q, f) => { try { return q.faceSurface(f)?.kind === 'plane'; } catch { return false; } };
// One edit on `doc`: push, window, line or separate box. `solids` limits it to those solids of the base, to make people meet more often.
export function choose(doc, rnd, solids) {
  const pickOf = (a) => a[Math.floor(rnd() * a.length)];
  const m = open(doc), q = K.query(m); const all = bodies(m); const list = solids ? all.filter((b, i) => i < solids) : all;
  const f = pickOf(list.flat()); const o = [...q.face(f).outline].map((v) => q.position(v)); const kind = pickOf(['push', 'window', 'window', 'line', 'box']);
  if (kind === 'box') { const x0 = +(rnd() * 26).toFixed(2), y0 = +(6 + rnd() * 20).toFixed(2); return { kind, face: null, run: (x) => box(x, x0, y0, 0, 1, 1, 1) }; }
  if (!flat(q, f)) return null;
  if (kind === 'push') { const d = +((rnd() - 0.4) * 1.2).toFixed(2) || 0.3; return { kind, face: f, run: (x) => push(x, f, d) }; }
  if (o.length !== 4) return null;
  const u = [0, 1, 2].map((i) => o[1][i] - o[0][i]), v = [0, 1, 2].map((i) => o[3][i] - o[0][i]); const at = (a, b) => [0, 1, 2].map((i) => o[0][i] + u[i] * a + v[i] * b);
  if (kind === 'line') { const a = 0.15 + rnd() * 0.7; return { kind, face: f, run: async (x) => must(await K.draw.line(x, { points: [at(a, 0), at(a, 1)] }), 'line') }; }
  const a = 0.1 + rnd() * 0.5, b = 0.1 + rnd() * 0.5, w = 0.15 + rnd() * 0.2, h = 0.15 + rnd() * 0.2, d = -(0.05 + rnd() * 0.15);
  return { kind, face: f, run: async (x) => { const z = await rect(x, [at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)]); await push(x, z.created.faces[0], d); } };
}
export const area = (m) => { const q = K.query(m); return +bodies(m).flat().reduce((t, f) => t + (q.face(f).area ?? 0), 0).toFixed(6); };
export const measure = (m) => ({ ...facts(m), area: area(m), solids: bodies(m).length });
export const same = (a, b) => a && b && Math.abs(a.vol - b.vol) < 1e-5 && Math.abs(a.area - b.area) < 1e-5;
export function tallier() { const t = {}; return { note(k, ex) { (t[k] ??= { n: 0, ex: [] }).n++; if (ex && t[k].ex.length < 5) t[k].ex.push(ex); }, print() { for (const [k, v] of Object.entries(t).sort()) console.log(String(v.n).padStart(5), k, v.ex.length ? '\n         ' + v.ex.join('\n         ') : ''); }, t }; }
