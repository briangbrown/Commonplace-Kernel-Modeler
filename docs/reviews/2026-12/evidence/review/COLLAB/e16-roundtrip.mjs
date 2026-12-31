// E16: ids, order and bytes across save -> load -> save; what a save says about tolerances; model identity.
import { K, load, seq, newModel, idsOf } from './lib.mjs';
await load('ana');
const m = newModel(); await seq(m);
const d1 = K.saveModel(m);
const l = K.loadModel(JSON.parse(JSON.stringify(d1)), { tolerances: 'keep' });
const d2 = K.saveModel(l.model);
const noV = (d) => { const { version, since, ...r } = d; return JSON.stringify(r); };
console.log('ids kept, in the same order:', JSON.stringify(idsOf(d1)) === JSON.stringify(idsOf(d2)));
console.log('save(load(save)) byte-equal apart from version/since:', noV(d1) === noV(d2));
console.log('second save has since:', JSON.stringify(d2.since).slice(0, 120), '| names the first save\'s version:', d2.since?.version === d1.version);
console.log('tolerances in the save:', JSON.stringify(d1.tolerances), '| toleranceSettings():', JSON.stringify(K.toleranceSettings()));
console.log('model.id original vs loaded vs clone:', m.id, l.model.id, m.clone().id);
console.log('format:', d1.format, d1.formatVersion, '| MESH_FORMAT_VERSION', K.MESH_FORMAT_VERSION);
