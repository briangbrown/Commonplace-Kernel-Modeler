// Compares two versions of the kernel's frozen API surface file and reports names added / removed / re-tiered.
import { readFileSync } from 'node:fs';
const load = (p) => JSON.parse(readFileSync(p, 'utf8')).surface;
const [a, b] = [load(process.argv[2]), load(process.argv[3])];
const names = (s) => { const m = new Map(); for (const [k, v] of Object.entries(s)) { const sp = k.lastIndexOf(' '); m.set(k, v.split(' ')[0]); } return m; };
const A = names(a), B = names(b);
const removed = [...A.keys()].filter((k) => !B.has(k));
const added = [...B.keys()].filter((k) => !A.has(k));
const retiered = [...A.keys()].filter((k) => B.has(k) && A.get(k) !== B.get(k));
const tierCount = (m) => { const c = {}; for (const t of m.values()) c[t] = (c[t] || 0) + 1; return c; };
console.log(process.argv[2].split('/').pop(), '->', process.argv[3].split('/').pop());
console.log('  names before:', A.size, JSON.stringify(tierCount(A)), ' after:', B.size, JSON.stringify(tierCount(B)));
console.log('  removed:', removed.length, ' added:', added.length, ' re-tiered:', retiered.length);
const short = (k) => k.replace('packages/', '').replace('/src/', ':').replace(/kernel\/|index\.ts|\.ts/g, '');
if (process.argv[4] === '-v') {
  console.log('  REMOVED:', removed.map(short).join(', '));
  console.log('  ADDED:', added.map(short).join(', '));
  console.log('  RE-TIERED:', retiered.map((k) => short(k) + ' ' + A.get(k) + '->' + B.get(k)).join(', '));
}
