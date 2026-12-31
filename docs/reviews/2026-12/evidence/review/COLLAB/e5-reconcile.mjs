// E5: the kernel's own three-way merge (`reconcile(base, mine, yours)`) on concurrent edits of one model:
// what merges by itself, what conflicts, what a refusal after someone else's edit looks like, and how long it takes.
import { K, load, newModel, must, summary } from './lib.mjs';
await load('ana');

const m0 = newModel();
let r = must(await K.draw.rectangle(m0, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m0, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const base = JSON.parse(JSON.stringify(K.saveModel(m0)));
const TOP = K.query(m0).pickFace([2, 1.5, 10], [0, 0, -1]).faceId;
const open = () => K.loadModel(JSON.parse(JSON.stringify(base)), { tolerances: 'keep' }).model;
const save = (m) => JSON.parse(JSON.stringify(K.saveModel(m)));

const windowAt = (x) => async (m) => {
    const d = must(await K.draw.rectangle(m, { corners: [[x, 0, 1], [x + 1, 0, 1], [x + 1, 0, 2], [x, 0, 2]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: -0.2 }), 'push');
};
const recess = async (m) => {
    const host = K.query(m).pickFace([10, 1.5, 1], [-1, 0, 0]).faceId;
    const d = must(await K.draw.circle(m, { center: [4, 1.5, 1], radius: 0.4, normal: [1, 0, 0], hostFaceId: host }), 'circle');
    must(await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: -0.1 }), 'push');
};
const pushTop = (d) => async (m) => { must(await K.offset(m, { mode: 'push', faceIds: [TOP], distance: d }), 'push top'); };
const lineOnTop = async (m) => { must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line'); };
const eraseTop = async (m) => { must(await K.erase(m, { entityIds: [TOP] }), 'erase top'); };
const cutCorner = async (m) => {
    const tool = newModel();
    must(await K.draw.cuboid(tool, { base: { kind: 'rectangle', corners: [[3, 2, 0], [5, 2, 0], [5, 4, 0], [3, 4, 0]] }, height: 1 }), 'cuboid');
    must(await K.subtract(m, { other: tool }), 'subtract');
};

async function scenario(name, mineEdit, yoursEdit) {
    const mine = open(); await mineEdit(mine);
    const yours = open(); await yoursEdit(yours);
    const dm = save(mine), dy = save(yours);
    const t0 = performance.now();
    const res = await K.reconcile(base, dm, dy);
    const ms = performance.now() - t0;
    const line = {
        ok: res.ok, ran: res.ran.length, conflicts: res.conflicts.map((c) => `${c.kind}${c.field ? ':' + c.field : ''}`).slice(0, 6), conflictCount: res.conflicts.length, regions: res.regions.length,
        yoursRecordedEdits: dy.since?.edits?.length ?? null, ms: +ms.toFixed(1),
        result: res.ok ? summary(res.model) : null, mine: summary(mine), yours: summary(yours),
    };
    console.log(`\n${name}\n  `, JSON.stringify(line));
    if (!res.ok && res.regions.length) {
        const picked = await K.reconcile(base, dm, dy, { picks: res.regions.map((region) => ({ region, side: 'mine' })) });
        console.log('   after picking "mine" in every region: ok', picked.ok, picked.ok ? JSON.stringify(summary(picked.model)) : `conflicts left ${picked.conflicts.length}`);
    }
    return res;
}

await scenario('S1 different walls: mine cuts a window in the front wall, yours a round recess in the right wall', windowAt(1), recess);
await scenario('S2 same wall, apart: mine a window at x=0.5, yours a window at x=2.5', windowAt(0.5), windowAt(2.5));
await scenario('S3 same wall, overlapping: mine a window at x=1, yours a window at x=1.5', windowAt(1), windowAt(1.5));
await scenario('S4 mine pushes the top up 1; yours draws a ridge line on the top at its old height', pushTop(1), lineOnTop);
await scenario('S5 both push the top: mine +1, yours +0.5', pushTop(1), pushTop(0.5));
await scenario('S6 mine erases the top face; yours pushes it up 0.5', eraseTop, pushTop(0.5));
await scenario('S7 mine a window; yours a Boolean cut (operand is a Model, so yours records no edits)', windowAt(1), cutCorner);
await scenario('S8 mine a Boolean cut; yours a window (yours records edits)', cutCorner, windowAt(1));
