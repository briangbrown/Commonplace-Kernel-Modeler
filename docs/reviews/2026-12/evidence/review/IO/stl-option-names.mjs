// The kernel-stl README writes the options as `unit` and `{ mesh }`; the published 0.2.0 type
// declarations say `units` and `{ model }`. Which does the code read? Run: node stl-option-names.mjs
import fs from 'node:fs';
const NM = new URL('./pkgs/node_modules/@commonplace-technologies/', import.meta.url).pathname;
const K = await import(`${NM}kernel/index.js`);
const { readStl, writeStl } = await import(`${NM}kernel-stl/index.js`);
await K.loadKernel();
const bytes = new Uint8Array(fs.readFileSync(new URL('./out/holed-block.stl', import.meta.url)));
const size = async (opts) => { const r = await readStl(bytes, opts); const b = K.query(r.bodies[0].model).bounds(); return { stated: r.unit, widthX_m: +(b.max[0] - b.min[0]).toFixed(4) }; };
const out = { 'readStl {units:"m"}': await size({ units: 'm' }), 'readStl {unit:"m"} (as the README writes it)': await size({ unit: 'm' }), 'readStl {} ': await size({}) };
const m = (await readStl(bytes, { units: 'mm' })).bodies[0].model;
try { out['writeStl [{model}]'] = writeStl([{ model: m }]).bytes.length; } catch (e) { out['writeStl [{model}]'] = 'threw ' + e.message; }
try { out['writeStl [{mesh}] (as the README writes it)'] = writeStl([{ mesh: m }]).bytes.length; } catch (e) { out['writeStl [{mesh}] (as the README writes it)'] = 'threw ' + e.message; }
console.log(JSON.stringify(out, null, 2));
