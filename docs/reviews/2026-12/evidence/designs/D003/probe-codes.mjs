// How many refusal codes can the verbs Plumbline calls return, and of which kinds?
import { K } from './k.mjs';
await K.loadKernel();
const verbs = ['draw.line', 'draw.rectangle', 'draw.circle', 'draw.arcTwoPoint', 'draw.cuboid', 'offset', 'erase', 'move', 'transformEntities', 'unite', 'subtract', 'intersect', 'sweep'];
const all = new Set(); const byKind = {}; const rows = [];
for (const v of verbs) {
  const codes = [...K.refusalCodes(v)];
  rows.push(`${v}: ${codes.length}`);
  for (const c of codes) { all.add(c); }
}
for (const c of all) { const k = K.refusalKind(c); byKind[k] = (byKind[k] || 0) + 1; }
console.log(rows.join('\n'));
console.log('pairs (verb, code):', rows.map((r) => +r.split(': ')[1]).reduce((a, b) => a + b, 0));
console.log('distinct codes:', all.size);
console.log('by kind:', JSON.stringify(byKind));
console.log('REFUSAL_KINDS:', JSON.stringify(K.REFUSAL_KINDS));
console.log('exports:', Object.keys(K).length);
try { K.refusalCodes('line'); console.log('refusalCodes("line") returned'); } catch (e) { console.log('refusalCodes("line") threw', e.constructor.name); }
console.log('MESH_FORMAT_VERSION', K.MESH_FORMAT_VERSION, '| version export:', ['VERSION', 'version', 'KERNEL_VERSION'].filter((n) => n in K));
