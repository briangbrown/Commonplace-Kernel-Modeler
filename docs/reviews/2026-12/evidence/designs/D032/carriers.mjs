import { K, newModel, save, open, stored, box, pick, push } from './lib.mjs';
const m = newModel(); await box(m, 0, 0, 0, 2, 2, 2); await box(m, 5, 0, 0, 2, 2, 2);
const d = save(m); for (const k of Object.keys(d.mesh)) console.log(k, Array.isArray(d.mesh[k]) ? d.mesh[k].length : typeof d.mesh[k], JSON.stringify(Array.isArray(d.mesh[k]) ? d.mesh[k][0] : d.mesh[k]).slice(0, 330));
const n = open(d); const e = save(n); const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
await push(n, pick(n, [1, 1, 50], [0, 0, -1]), 0.5); const a = save(n);
for (const k of Object.keys(d.mesh)) { const A = new Map(d.mesh[k].map((r) => [r.id, r])), C = new Map(a.mesh[k].map((r) => [r.id, r])); const ch = [...C].filter(([i, r]) => A.has(i) && !same(A.get(i), r)), add = [...C].filter(([i]) => !A.has(i)), del = [...A].filter(([i]) => !C.has(i)); console.log(`${k}: changed ${ch.length} added ${add.length} removed ${del.length}`, ch.slice(0, 2).map(([i, r]) => JSON.stringify([A.get(i), r]).slice(0, 420))); }
