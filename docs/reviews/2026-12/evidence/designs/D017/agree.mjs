import { K, readModel, cut, area, kernelCut, unit } from './slice.mjs';
import * as S from './shapes.mjs';
const list = { 'walls with openings': await S.walls(), 'gable roof': await S.roof() };
{ const m = new K.Model(); await S.cyl(m, 0,0,0, 1.2, 3); list['cylinder'] = m; }
for (const k of ['ring', 'cone', 'torus']) try { list[k] = await S.revolved(k); } catch (e) { console.log(k, 'not built:', e.message); }
try { list['slab with round hole'] = await S.tube(); } catch (e) { console.log('tube', e.message); }
const planes = [['level 1.2 m', [0,0,1], 1.2], ['level 0.1 m', [0,0,1], .1], ['level 2.6 m', [0,0,1], 2.6], ['upright, y 1.8 m', [0,1,0], 1.8], ['upright, skewed', [1,.37,0], 1.1], ['tilted', [.3,.5,1], 1.4]];
let n = 0, ok = 0; for (const [name, m] of Object.entries(list)) { const rm = readModel(m); for (const [pn, v, w] of planes) { const p = { n: unit(v), w }; const t = performance.now(), stat = {}, r = cut(rm, p, stat), ms = performance.now() - t, a = area(r, p.n), k = await kernelCut(m, p); if (!r.loops.length && !k.area) continue; n++; const d = k.refused ? null : a - k.area, rel = d === null ? null : d / k.area; if (rel !== null && Math.abs(rel) < 2e-3 && !r.open) ok++; console.log(name.padEnd(22), pn.padEnd(18), 'faces', String(rm.faces.size).padStart(3), 'loops', r.loops.length, 'open', r.open, 'ours', a.toFixed(6), 'kernel', k.refused ?? k.area.toFixed(6), k.engine ?? '', 'faceted', k.faceted ?? '', 'rel', rel === null ? '-' : rel.toExponential(1), 'ms', ms.toFixed(2), 'kernel ms', k.ms.toFixed(0), 'gap mm', ((stat.gap??0)*1000).toFixed(2), stat.miss ? JSON.stringify(stat.miss).slice(0,300) : ''); } }
console.log('cases', n, 'agree within 0.2%', ok);
