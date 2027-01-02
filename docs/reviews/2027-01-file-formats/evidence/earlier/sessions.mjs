// Sizes of JSON, of tables in JSON and in CBOR, and of our own columns (columnar.mjs), which were not chosen: for the saved models of the
// application, and for House with the ids of one, five and twenty sessions.
// Run: PLUMBLINE=.. MODELS=.. node sessions.mjs [model]      It needs the model house, or another from ../models.mjs.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { encode, decode } from './columnar.mjs'; import { baseText, differs, KERNEL, load } from './common.mjs';
import * as small from './small.mjs'; import * as json from './json.mjs';
const K = await import(KERNEL); await K.loadKernel();
const z = (b) => zlib.deflateRawSync(b).length;
const row = (name, list) => { const s = { json: 0, jsonTab: 0, cborTab: 0, col: 0 }; let bad = ''; 
  for (const d of list) { s.json += z(baseText(d)); for (const [k, c] of [['jsonTab', json.tab], ['cborTab', small.tabLists], ['col', { enc: encode, dec: decode }]]) { try { const b = c.enc(d); s[k] += z(b); const e = differs(d, c.dec(Uint8Array.from(b))); if (e) bad += ` ${k}:${e}`; } catch (e) { bad += ` ${k}:${e.message.slice(0, 80)}`; } } }
  console.log(name.padEnd(40), String(list.length).padStart(4), Object.values(s).map((n) => String(n).padStart(9)).join(' '), ' % of JSON:', Object.values(s).slice(1).map((n) => (100 * n / s.json).toFixed(1)).join(' '), bad); };
console.log('definitions; deflated bytes: JSON, JSON tables, CBOR tables, columns 1');
const dir = `${process.env.PLUMBLINE}/tests/models/`, real = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'records.json')) { const d = JSON.parse(fs.readFileSync(dir + f)), l = [d.root, ...d.defs].map((e) => { const r = K.loadModel(e.mesh, { tolerances: 'keep' }); if (!r.ok) { console.log(f, r.error); return null; } const s = K.saveModel(r.model); return { kernelFormat: s.formatVersion, mesh: JSON.parse(JSON.stringify(s.mesh)), faces: {}, edges: {} }; }).filter((x) => x && x.mesh.halfEdges.length); real.push(...l); row(f, l); }
row('all saved models', real);
const name = process.argv[2] ?? 'house', house = load(name);
row(name, house);
// the same House, edited over S sessions: a writer per session, ids in runs as sessions would leave them
let seed = 7; const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const ID = /^s[0-9a-z]+_[0-9a-z]+$/;
for (const S of [5, 20]) for (const scatter of [0, 1]) { const list = house.map((d) => { const w = Array.from({ length: S }, () => 's' + Math.floor(r() * 36 ** 7).toString(36).padStart(7, '0')), base = w.map(() => Math.floor(r() * 50000)), map = new Map(); let run = 0, cur = 0;
    const ren = (s) => { if (!ID.test(s)) return s; let m = map.get(s); if (!m) { if (--run < 0) { run = scatter ? 0 : Math.floor(r() * 60); cur = Math.floor(r() * S); } map.set(s, m = `${w[cur]}_${(base[cur] += 1 + Math.floor(r() * 3)).toString(36)}`); } return m; };
    const go = (v) => typeof v === 'string' ? ren(v) : Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [ren(k), go(x)])) : v; return go(d); });
  row(`${name}, ${S} writers each, ${scatter ? 'mixed id by id' : 'in runs'}`, list); }
