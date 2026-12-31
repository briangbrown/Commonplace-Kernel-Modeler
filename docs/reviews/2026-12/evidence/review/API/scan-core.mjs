// Which interface-layer names do sections 1-5 of app.js (lines 1-768: helpers, units, document,
// transactions, operations) refer to?   node scan-core.mjs
import fs from 'node:fs';
const src = fs.readFileSync(process.env.PLUMBLINE + '/app.js', 'utf8').split('\n').slice(0, 768);
const names = ['document.', 'window.', 'localStorage', '$(', 'renderer', 'canvas', 'viewEl', 'cam.', 'camera', 'placements', 'requestRender', 'setStatus(', 'syncView(', 'clearPreview(', 'activeTool(', 'selection.', 'clearSelection(', 'state.units', 'state.editInst', 'state.tool'];
const out = {};
for (const n of names) { const lines = []; src.forEach((l, i) => { if (l.includes(n)) lines.push(i + 1); }); out[n] = lines; }
console.log(JSON.stringify(out, null, 1));
