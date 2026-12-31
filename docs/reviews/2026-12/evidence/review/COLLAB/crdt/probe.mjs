// E17: approach B probe. The document envelope (instances, names, colors) as a replicated map, with each
// definition's geometry as an opaque value replaced whole. Measures update sizes, what replacing a big value
// many times does to the stored state, and what two concurrent replacements of one definition do.
// Library: yjs 13.6.33 (installed in this folder only). Geometry values are the E6 saves.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as Y from 'yjs';
const gz = (u8) => gzipSync(Buffer.from(u8), { level: 9 }).length;
const wall = readFileSync(new URL('../e6-wall-24.json', import.meta.url), 'utf8');   // 102 faces, 115 KB

const doc = new Y.Doc();
const sizes = [];
doc.on('update', (u) => sizes.push(u.length));
const insts = doc.getMap('insts'), defs = doc.getMap('defs'), colors = doc.getMap('colors');

// envelope edits
const row = (label) => { console.log(label.padEnd(58), 'update bytes', String(sizes.at(-1)).padStart(7)); };
doc.transact(() => { const i = new Y.Map(); i.set('defId', 'd-1'); i.set('matrix', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1.3716, -1.3716, 0.1524, 1]); insts.set('i-1', i); }); row('add an instance (def id + 16 numbers)');
insts.get('i-1').set('matrix', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3.5052, -1.3716, 0.1524, 1]); row('move that instance (replace its matrix)');
doc.transact(() => { const d = new Y.Map(); d.set('name', 'Post'); defs.set('d-1', d); }); row('add a definition record with a name');
defs.get('d-1').set('name', 'Porch post'); row('rename it');
colors.set('d-1/ana_b1f', '#c96f4a'); row('paint one face (key = def id + face id)');

// geometry as an opaque value, replaced whole on every commit
defs.get('d-1').set('mesh', wall); row(`set the definition's geometry (${wall.length} byte string)`);
const before = Y.encodeStateAsUpdate(doc).length;
for (let k = 0; k < 50; k++) defs.get('d-1').set('mesh', wall.replace('"version":"', `"version":"${k}-`));
row('replace it again (each of 50 times)');
const after = Y.encodeStateAsUpdate(doc);
console.log('\nstored state after 1 geometry value:', before, 'bytes | after 50 more replacements:', after.length, `bytes (gzip ${gz(after)}), gc =`, doc.gc);

// the same with garbage collection off (needed to keep version history / snapshots in this library)
const keep = new Y.Doc({ gc: false });
for (let k = 0; k < 51; k++) keep.getMap('defs').set('mesh', wall.replace('"version":"', `"version":"${k}-`));
console.log('same 51 writes with gc off (history kept):', Y.encodeStateAsUpdate(keep).length, 'bytes');

// two people replace the same definition's geometry at the same time
const a = new Y.Doc(), b = new Y.Doc();
a.getMap('defs').set('mesh', 'base'); Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
a.getMap('defs').set('mesh', 'ANA: base + window');
b.getMap('defs').set('mesh', 'BOB: base + recess');
const ua = Y.encodeStateAsUpdate(a), ub = Y.encodeStateAsUpdate(b);
Y.applyUpdate(a, ub); Y.applyUpdate(b, ua);
console.log('\nconcurrent replacement of one opaque value -> both replicas hold:', JSON.stringify(a.getMap('defs').get('mesh')), '/', JSON.stringify(b.getMap('defs').get('mesh')), '(one edit is silently dropped; client ids', a.clientID, b.clientID, ')');

// concurrent envelope edits on different keys merge
const c = new Y.Doc(), d = new Y.Doc();
c.getMap('insts').set('i-1', 'at A'); c.getMap('insts').set('i-2', 'at B'); Y.applyUpdate(d, Y.encodeStateAsUpdate(c));
c.getMap('insts').set('i-1', 'moved by ana'); d.getMap('insts').set('i-2', 'moved by bob'); d.getMap('insts').delete('i-1');
Y.applyUpdate(c, Y.encodeStateAsUpdate(d)); Y.applyUpdate(d, Y.encodeStateAsUpdate(c));
console.log('ana moves i-1 while bob deletes i-1 and moves i-2 ->', JSON.stringify(c.getMap('insts').toJSON()), '=', JSON.stringify(d.getMap('insts').toJSON()));
