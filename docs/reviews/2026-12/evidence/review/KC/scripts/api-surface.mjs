// Tallies the kernel's frozen API surface (scripts/kernel/api-surface.json) by entry point and tier,
// and reports the tier of each name Plumbline's brief says it uses.
import { readFileSync } from 'node:fs';
const s = JSON.parse(readFileSync(process.argv[2], 'utf8')).surface;
const byEntry = new Map(); const tiers = new Map();
const byName = new Map();
for (const [key, val] of Object.entries(s)) {
  const sp = key.lastIndexOf(' '); const entry = key.slice(0, sp); const name = key.slice(sp + 1);
  const tier = val.split(' ')[0];
  tiers.set(tier, (tiers.get(tier) || 0) + 1);
  const e = byEntry.get(entry) || {}; e[tier] = (e[tier] || 0) + 1; byEntry.set(entry, e);
  const l = byName.get(name) || []; l.push(entry + ' => ' + val); byName.set(name, l);
}
console.log('total names:', Object.keys(s).length, 'tiers:', Object.fromEntries(tiers));
for (const [e, t] of byEntry) console.log('  ', e.padEnd(52), JSON.stringify(t));
const used = ['loadKernel','Model','query','draw','offset','transformEntities','planTransform','erase','sweep','unite','subtract','intersect','move','undo','redo','tessellate','saveModel','loadModel','validate','paperModel','paperPdf','writeStep','Matrix4','canRun','merge','imprint','setFaceColor','paint','copy','duplicate','mirror','tag','setTolerance','setCacheBudget'];
console.log('\nNames the app uses (brief.md "Kernel essentials") and a few it might want:');
for (const n of used) console.log('  ', n.padEnd(20), (byName.get(n) || ['-- not in surface file --']).join(' | '));
