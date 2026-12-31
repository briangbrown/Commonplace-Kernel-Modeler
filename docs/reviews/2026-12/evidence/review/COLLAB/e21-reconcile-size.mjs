// E21: how long the kernel's three-way merge takes on bigger definitions (two people each add one recess,
// apart, to the same wall). node e21-reconcile-size.mjs <24|249>
import { readFileSync } from 'node:fs';
import { K, load, must, summary } from './lib.mjs';
await load('ana');
const n = process.argv[2];
const base = JSON.parse(readFileSync(new URL(`./e6-wall-${n}.json`, import.meta.url), 'utf8'));
const open = () => K.loadModel(JSON.parse(JSON.stringify(base)), { tolerances: 'keep' }).model;
const recess = async (m, x) => {
    const r = must(await K.draw.rectangle(m, { corners: [[x, 0, 0.05], [x + 0.1, 0, 0.05], [x + 0.1, 0, 0.3], [x, 0, 0.3]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.05 }), 'push');
};
const mine = open(); await recess(mine, 0.05);
const yours = open(); await recess(yours, 0.2);
const dm = JSON.parse(JSON.stringify(K.saveModel(mine))), dy = JSON.parse(JSON.stringify(K.saveModel(yours)));
const times = [];
let res;
for (let i = 0; i < 3; i++) { const t = performance.now(); res = await K.reconcile(base, dm, dy); times.push(+(performance.now() - t).toFixed(0)); }
console.log(JSON.stringify({ wall: n, baseFaces: base.mesh.faces.length, ok: res.ok, ran: res.ran.length, conflicts: res.conflicts.length, msEachOf3: times, result: res.ok ? summary(res.model) : null }));
const t = performance.now(); const d = K.diff(base, dm); console.log('diff(base, mine): ms', +(performance.now() - t).toFixed(1), '| face lines', d.faces.length, d.faces.slice(0, 3).map((f) => f.kind).join(','));
