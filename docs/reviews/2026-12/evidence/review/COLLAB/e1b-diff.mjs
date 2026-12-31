// E1b: where do two runs of the same verbs in one process differ once ids are renamed by first appearance?
import { K, load, seq, newModel, canon } from './lib.mjs';
await load(process.argv[2] || null);
const run = async () => { const m = newModel(); await seq(m); return K.saveModel(m); };
const a = JSON.parse(canon(await run(), { renameIds: true }));
const b = JSON.parse(canon(await run(), { renameIds: true }));
let shown = 0;
const walk = (x, y, path) => {
    if (shown > 25) return;
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (Array.isArray(x) && Array.isArray(y)) {
        if (x.length !== y.length) { console.log(path, 'length', x.length, y.length); shown++; }
        for (let i = 0; i < Math.min(x.length, y.length); i++) walk(x[i], y[i], `${path}[${i}]`);
        return;
    }
    if (x && y && typeof x === 'object' && typeof y === 'object') {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], `${path}.${k}`);
        return;
    }
    console.log(path, JSON.stringify(x), '!=', JSON.stringify(y)); shown++;
};
walk(a, b, '');
console.log('differences shown:', shown);
for (const k of Object.keys(a.mesh)) console.log(k, a.mesh[k].length, b.mesh[k].length, JSON.stringify(a.mesh[k]) === JSON.stringify(b.mesh[k]));
