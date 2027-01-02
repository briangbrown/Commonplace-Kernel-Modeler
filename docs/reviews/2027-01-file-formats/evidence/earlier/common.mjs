// What the earlier trials share: the baseline, exact comparison, and timing. The models are those of ../models.mjs.
import { load as model } from '../models.mjs';
export const KERNEL = `${process.env.PLUMBLINE}/node_modules/@commonplace-technologies/kernel/index.js`;
/** The definitions of a model. */
export const load = (name) => Object.values(model(name).contents);
export const sortKeys = (v) => { if (Array.isArray(v)) return v.map(sortKeys); if (!v || typeof v !== 'object') return v; const o = {}; for (const k of Object.keys(v).sort()) o[k] = sortKeys(v[k]); return o; };
export const baseText = (v) => JSON.stringify(sortKeys(v)); // D011's canonical JSON
/** Equal value by value, bit for bit, the order of members aside; the path of the first difference, or null. */
export function differs(a, b, path = '$') {
    if (typeof a !== typeof b) return path;
    if (a === null || b === null || typeof a !== 'object') return Object.is(a, b) ? null : path;
    if (Array.isArray(a) !== Array.isArray(b)) return path;
    if (Array.isArray(a)) { if (a.length !== b.length) return path + '.length'; for (let i = 0; i < a.length; i++) { const d = differs(a[i], b[i], `${path}[${i}]`); if (d) return d; } return null; }
    const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b);
    if (ka.length !== kb.length) return path + ' members';
    for (const k of ka) { if (!Object.prototype.hasOwnProperty.call(b, k)) return `${path}.${k}`; const d = differs(a[k], b[k], `${path}.${k}`); if (d) return d; }
    return null;
}
export const median = (t) => [...t].sort((a, b) => a - b)[t.length >> 1];
export async function timed(runs, f) { const t = []; for (let i = 0; i < runs; i++) { const s = performance.now(); await f(); t.push(performance.now() - s); } return median(t); }
/** Bytes through a CompressionStream or its opposite. Written straight into it: by way of a Blob and a Response it takes four to twelve times as long. */
export async function pipe(bytes, through) {
    const w = through.writable.getWriter(), r = through.readable.getReader(), parts = []; let n = 0;
    w.write(bytes).catch(() => {}); w.close().catch(() => {});
    for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
    if (parts.length === 1) return parts[0];
    const all = new Uint8Array(n); n = 0; for (const p of parts) { all.set(p, n); n += p.length; } return all;
}
export const deflate = (b) => pipe(b, new CompressionStream('deflate-raw')), inflate = (b) => pipe(b, new DecompressionStream('deflate-raw'));
