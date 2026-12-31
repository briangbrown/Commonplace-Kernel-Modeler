// E14: (a) two saves of an unchanged model are not byte-equal (a fresh `version` each time);
// (b) how the kernel's embedded record (`since.became` + `since.edits`) grows in the saves the app writes,
//     for a model that was loaded from a save (the app's state after every page reload) and then edited.
import { readFileSync } from 'node:fs';
import { K, load, must, gz } from './lib.mjs';
await load('ana');
const text = readFileSync(new URL('./e6-wall-24.json', import.meta.url), 'utf8');
let m = K.loadModel(JSON.parse(text), { tolerances: 'keep' }).model;

const a = JSON.stringify(K.saveModel(m)), b = JSON.stringify(K.saveModel(m));
const strip = (s) => { const d = JSON.parse(s); delete d.version; return JSON.stringify(d); };
console.log('(a) two saves of the same unchanged model: byte-equal?', a === b, '| equal without `version`?', strip(a) === strip(b));

const size = (x) => (x === undefined ? 0 : JSON.stringify(x).length);
const rows = [];
const row = (label) => { const d = K.saveModel(m); const s = JSON.stringify(d); rows.push({ after: label, saveBytes: s.length, gzip: gz(s), meshBytes: size(d.mesh), becameBytes: size(d.since?.became), editsBytes: size(d.since?.edits), edits: d.since?.edits?.length ?? null, sinceShare: +((size(d.since)) / s.length).toFixed(2) }); };
row('load');
let n = 0;
const recess = async () => { // a small blind recess in the free strip at the foot of the wall
    const x = 0.02 + n * 0.035; n++;
    const r = must(await K.draw.rectangle(m, { corners: [[x, 0, 0.05], [x + 0.02, 0, 0.05], [x + 0.02, 0, 0.3], [x, 0, 0.3]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.05 }), 'push');
};
for (let i = 1; i <= 8; i++) { await recess(); if ([1, 2, 4, 8].includes(i)) row(`${i} recess(es) = ${2 * i} verbs`); }
// reload (what the app does on the next page load) and go on
m = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }).model;
row('reload');
await recess(); row('reload + 1 recess');
must(await K.move(m, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1] } }), 'move'); row('+ rigid move of the whole model');
console.log('(b)'); console.table(rows);
