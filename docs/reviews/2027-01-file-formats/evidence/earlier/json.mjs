import { packer } from './tables.mjs';
const te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const sorted = (v) => { if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(sorted); if (ArrayBuffer.isView(v)) return Array.from(v); const o = {}; for (const k of Object.keys(v).sort()) o[k] = sorted(v[k]); return o; };
const p = packer();
export const rec = { enc: (d) => te.encode(JSON.stringify(sorted(d))), dec: (b) => JSON.parse(td.decode(b)) };
export const tab = { enc: (d) => te.encode(JSON.stringify(sorted(p.pack(d)))), dec: (b) => p.unpack(JSON.parse(td.decode(b))) };
