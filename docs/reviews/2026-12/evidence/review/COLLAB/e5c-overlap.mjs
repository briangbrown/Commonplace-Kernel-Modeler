// E5c: the overlapping-windows case of E5 in detail: the conflicts, and what picking a side leaves.
import { K, load, newModel, must, summary } from './lib.mjs';
await load('ana');
const m0 = newModel();
let r = must(await K.draw.rectangle(m0, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m0, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const base = JSON.parse(JSON.stringify(K.saveModel(m0)));
const open = () => K.loadModel(JSON.parse(JSON.stringify(base)), { tolerances: 'keep' }).model;
const windowAt = async (m, x) => { const d = must(await K.draw.rectangle(m, { corners: [[x, 0, 1], [x + 1, 0, 1], [x + 1, 0, 2], [x, 0, 2]] }), 'rect'); must(await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: -0.2 }), 'push'); };
const mine = open(); await windowAt(mine, 1);
const yours = open(); await windowAt(yours, 1.5);
const dm = JSON.parse(JSON.stringify(K.saveModel(mine))), dy = JSON.parse(JSON.stringify(K.saveModel(yours)));
const first = await K.reconcile(base, dm, dy);
const brief = (c) => `${c.kind}${c.id ? ' on ' + c.id : ''}${c.field ? ' field ' + c.field : ''}`;
console.log('first: ok', first.ok, '| conflicts:', first.conflicts.map(brief), '| regions:', first.regions.map((g) => `${g.faces.length} face(s), conflicts ${g.conflicts}`));
for (const side of ['mine', 'yours']) {
    const p = await K.reconcile(base, dm, dy, { picks: first.regions.map((region) => ({ region, side })) });
    console.log(`pick ${side}: ok`, p.ok, '| left:', p.conflicts.map(brief), '| picked:', p.picked.length, p.ok ? JSON.stringify(summary(p.model)) : '');
}
// the same two edits made one after the other (what a server-ordered log would do)
const seqm = open(); await windowAt(seqm, 1);
let res; try { await windowAt(seqm, 1.5); res = summary(seqm); } catch (e) { res = e.message; }
console.log('sequential (mine then yours on one model):', JSON.stringify(res));
