// Like surface-diff.mjs, but normalizes entry-point paths so a repository re-layout does not read as churn.
// Key = <logical entry> + name, where logical entry is e.g. "kernel:experimental", "kernel-step:index".
import { readFileSync } from 'node:fs';
const norm = (entry) => {
  let m = entry.match(/^packages\/([^/]+)\/src\/(?:[^/]+\/)?([^/]+)\.ts$/); // packages/kernel/src/kernel/experimental.ts
  if (m) return m[1] + ':' + m[2];
  m = entry.match(/^src\/(kernel[^/]*)\/([^/]+)\.ts$/); // src/kernel/experimental.ts, src/kernel-step/index.ts
  if (m) return m[1] + ':' + m[2];
  m = entry.match(/^src\/api\/([^/]+)\.ts$/); // src/api/kernel.ts
  if (m) return 'kernel:' + m[1];
  return entry;
};
const load = (p) => { const s = JSON.parse(readFileSync(p, 'utf8')).surface; const m = new Map(); for (const [k, v] of Object.entries(s)) { const sp = k.lastIndexOf(' '); m.set(norm(k.slice(0, sp)) + ' ' + k.slice(sp + 1), v.split(' ')[0]); } return m; };
const A = load(process.argv[2]), B = load(process.argv[3]);
const removed = [...A.keys()].filter((k) => !B.has(k));
const added = [...B.keys()].filter((k) => !A.has(k));
const retiered = [...A.keys()].filter((k) => B.has(k) && A.get(k) !== B.get(k));
console.log(process.argv[2].split('/').pop(), '->', process.argv[3].split('/').pop(), '| before', A.size, 'after', B.size, '| removed', removed.length, 'added', added.length, 're-tiered', retiered.length, '| share of the earlier names removed:', (100 * removed.length / A.size).toFixed(1) + '%');
const group = (list) => { const g = {}; for (const k of list) { const [e, n] = k.split(' '); (g[e] ||= []).push(n); } return g; };
if (process.argv[4] === '-v') {
  console.log('REMOVED by entry:'); for (const [e, n] of Object.entries(group(removed))) console.log('  ', e, '(' + n.length + '):', n.join(', '));
  console.log('ADDED by entry:'); for (const [e, n] of Object.entries(group(added))) console.log('  ', e, '(' + n.length + '):', n.join(', '));
  console.log('RE-TIERED:', retiered.map((k) => k + ' ' + A.get(k) + '->' + B.get(k)).join(', '));
}
