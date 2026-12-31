// E7: how long one typical verb takes in Node at about 10, 100 and 1000 faces, and how long the
// snapshot path takes (save, stringify, parse, load, clone, tessellate, validate). Median of 5 after 1 warm-up
// (3 for the 1000-face wall). Models are the ones E6 wrote.
// node e7-timing.mjs <wall|boxes> <n>
import { readFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { K, load, must, summary } from './lib.mjs';
const [kind, n] = process.argv.slice(2);
await load('ana');
const text = readFileSync(new URL(`./e6-${kind}-${n}.json`, import.meta.url), 'utf8');
const m = K.loadModel(JSON.parse(text), { tolerances: 'keep' }).model, q = K.query(m);
const s = summary(m);
const reps = s.faces > 500 && kind === 'wall' ? 3 : 5;
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = { model: `${kind}-${n}`, faces: s.faces, load1: +loadavg()[0].toFixed(2) };

// time a verb: run, measure, undo so the model is the same for the next repetition
async function verb(name, make) {
    const times = [];
    for (let i = 0; i <= reps; i++) {
        const { run, steps = 1 } = await make();
        const t = performance.now();
        const r = await run();
        const ms = performance.now() - t;
        if (!r.ok) { out[name] = `refused: ${r.error.code}`; return; }
        if (i > 0) times.push(ms);
        for (let k = 0; k < steps; k++) K.undo(m);
    }
    out[name] = +med(times).toFixed(1);
}
function sync(name, fn) {
    const times = [];
    for (let i = 0; i <= reps; i++) { const t = performance.now(); fn(); const ms = performance.now() - t; if (i > 0) times.push(ms); }
    out[name] = +med(times).toFixed(1);
}

// where to draw: a free patch of the big front face (wall), or the top of the first box
const P = kind === 'wall'
    ? { rect: [[0.05, 0, 0.05], [0.3, 0, 0.05], [0.3, 0, 0.3], [0.05, 0, 0.3]], depth: -0.1, line: [[0.05, 0, 0.35], [0.3, 0, 0.35]], pick: [[0.175, -5, 0.175], [0, 1, 0]] }
    : { rect: [[0.2, 0.2, 1], [0.8, 0.2, 1], [0.8, 0.8, 1], [0.2, 0.8, 1]], depth: -0.2, line: [[0, 0.5, 1], [1, 0.5, 1]], pick: [[0.5, 0.5, 5], [0, 0, -1]] };

await verb('draw.rectangle on a face', async () => ({ run: () => K.draw.rectangle(m, { corners: P.rect }) }));
await verb('draw.line across a face', async () => ({ run: () => K.draw.line(m, { points: P.line }) }));
// a blind recess: needs the rectangle first; time only the push, undo both
{
    const times = [];
    for (let i = 0; i <= reps; i++) {
        const d = must(await K.draw.rectangle(m, { corners: P.rect }), 'rect');
        const t = performance.now();
        const r = await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: P.depth });
        const ms = performance.now() - t;
        if (i > 0) times.push(ms);
        if (r.ok) K.undo(m); K.undo(m);
        if (!r.ok) { out['offset push (recess)'] = `refused: ${r.error.code}`; break; }
    }
    if (times.length) out['offset push (recess)'] = +med(times).toFixed(1);
}
{
    const times = [];
    for (let i = 0; i <= reps; i++) {
        const d = must(await K.draw.rectangle(m, { corners: P.rect }), 'rect');
        const t = performance.now();
        const r = await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: P.depth }, { dryRun: true });
        const ms = performance.now() - t;
        if (i > 0) times.push(ms);
        K.undo(m);
        if (!r.ok) { out['offset push, dry run'] = `refused: ${r.error.code}`; break; }
    }
    if (times.length) out['offset push, dry run'] = +med(times).toFixed(1);
}
const face = q.pickFace(...P.pick)?.faceId;
await verb('offset push of a whole face (+0.1)', async () => ({ run: () => K.offset(m, { mode: 'push', faceIds: [face], distance: 0.1 }) }));
await verb('transformEntities (move a face 0.1)', async () => ({ run: () => K.transformEntities(m, { entityIds: [face], matrix: { elements: kind === 'wall' ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.1, 0, 1] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.1, 1] } }, { bend: 'fold' }) }));
await verb('erase a face', async () => ({ run: () => K.erase(m, { entityIds: [face] }) }));
await verb('move (rigid, whole model)', async () => ({ run: () => K.move(m, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1] } }) }));
{
    // undo and redo of one committed step (a rectangle drawn on a face), timed apart; left undone at the end
    const tu = [], tr = [];
    must(await K.draw.rectangle(m, { corners: P.rect }), 'rect');
    for (let i = 0; i <= reps; i++) {
        let t = performance.now(); K.undo(m); const u = performance.now() - t;
        t = performance.now(); K.redo(m); const r = performance.now() - t;
        if (i > 0) { tu.push(u); tr.push(r); }
    }
    K.undo(m);
    out['undo of the last step'] = +med(tu).toFixed(1);
    out['redo of the last step'] = +med(tr).toFixed(1);
}

let doc, parsed;
sync('saveModel', () => { doc = K.saveModel(m); });
let str; sync('JSON.stringify', () => { str = JSON.stringify(doc); });
sync('JSON.parse', () => { parsed = JSON.parse(str); });
sync('loadModel', () => { K.loadModel(JSON.parse(str), { tolerances: 'keep' }); });
out.loadModel = +(out.loadModel - out['JSON.parse']).toFixed(1);
sync('clone', () => { m.clone(); });
sync('tessellate().frame()', () => { K.tessellate(m).frame({ curvature: false, faceDebug: false }); });
sync('validate', () => { K.validate(m); });
out.snapshotBytes = str.length;
console.log(JSON.stringify(out));
