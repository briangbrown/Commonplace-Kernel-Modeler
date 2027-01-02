// Differences between two saved versions of one definition (or of the document record): by record id, and in a record by member.
// Exact: the sign of zero and the order of the records count. Both directions are kept, so a difference goes forward and back.
import zlib from 'node:zlib';
import { encode, decode } from './small-cbor.mjs';
export { encode, decode };
export const deflate = (b) => zlib.deflateRawSync(b); // level 6, as CompressionStream('deflate-raw') uses
export const inflate = (b) => zlib.inflateRawSync(b);

export function same(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; }
    let n = 0; for (const k in a) if (a[k] !== undefined) { n++; if (!same(a[k], b[k])) return false; }
    for (const k in b) if (b[k] !== undefined) n--;
    return n === 0;
}
export function where(a, b, p = '') { // the first place where two values differ
    if (Object.is(a, b)) return '';
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return `${p}: ${Object.is(a, -0) ? '-0' : JSON.stringify(a)} / ${Object.is(b, -0) ? '-0' : JSON.stringify(b)}`;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const w = where(a[k], b[k], `${p}.${k}`); if (w) return w; }
    return '';
}
const isTable = (v) => Array.isArray(v) && v.every((r) => r && typeof r === 'object' && typeof r.id === 'string');

/** { added: [[place, record]], removed: [[place, record]], changed: [[id, { member: [before, after] }]], order?: [before ids, after ids] } or null */
function diffTable(a, b) {
    const added = [], removed = [], changed = [];
    const one = (x, y) => {
        if (x === y) return;
        let m = null;
        for (const k in x) if (!same(x[k], y[k])) (m ??= {})[k] = [x[k], y[k]];
        for (const k in y) if (!(k in x)) (m ??= {})[k] = [undefined, y[k]];
        if (m) changed.push([y.id, m]);
    };
    const n = Math.min(a.length, b.length); let s = 0;
    for (; s < n && a[s].id === b[s].id; s++) one(a[s], b[s]);
    let order = null;
    if (s < a.length || s < b.length) {
        const inA = new Map(), inB = new Set(); for (let i = s; i < a.length; i++) inA.set(a[i].id, i);
        let last = -1, moved = false;
        for (let i = s; i < b.length; i++) {
            const r = b[i]; inB.add(r.id); const j = inA.get(r.id);
            if (j === undefined) added.push([i, r]); else { if (j < last) moved = true; last = j; one(a[j], r); }
        }
        for (let i = s; i < a.length; i++) if (!inB.has(a[i].id)) removed.push([i, a[i]]);
        if (moved) order = [a.slice(s).map((r) => r.id), b.slice(s).map((r) => r.id)];
    }
    return added.length || removed.length || changed.length || order ? { added, removed, changed, ...(order && { order, from: s }) } : null;
}
/** What changed between two versions, or null. Each is an object whose members are tables of records with ids, or plain values. */
export function diff(a, b) {
    const d = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const x = a[k], y = b[k];
        if (x === y) continue;
        if (isTable(x ?? []) && isTable(y ?? []) && x !== undefined && y !== undefined) { const t = diffTable(x, y); if (t) d[k] = t; }
        else if (!same(x, y)) d[k] = { value: [x, y] };
    }
    return Object.keys(d).length ? d : null;
}
/** The version after `d`, or with `back` the one before it. The versions given are not changed. */
export function apply(base, d, back = false) {
    const out = { ...base }, to = back ? 0 : 1;
    for (const k in d) {
        const t = d[k];
        if (t.value) { if (t.value[to] === undefined) delete out[k]; else out[k] = t.value[to]; continue; }
        const gone = back ? t.added : t.removed, come = back ? t.removed : t.added, table = base[k];
        const places = new Map(), need = t.changed.length || t.order;
        let list = table;
        if (gone.length) { const at = new Set(gone.map(([i, r]) => { if (table[i]?.id !== r.id) throw Error(`${k} ${r.id} is not at its place`); return i; })); list = table.filter((_, i) => !at.has(i)); }
        else list = table.slice();
        if (come.length) { // places in the resulting list, ascending
            const merged = new Array(list.length + come.length); let i = 0, j = 0;
            for (let p = 0; p < merged.length; p++) merged[p] = j < come.length && come[j][0] === p && !t.order ? come[j++][1] : i < list.length ? list[i++] : come[j++][1];
            list = merged;
        }
        if (need) for (let i = 0; i < list.length; i++) places.set(list[i].id, i);
        for (const [id, m] of t.changed) {
            const i = places.get(id); if (i === undefined) throw Error(`${k} ${id} is not there`);
            const r = { ...list[i] };
            for (const f in m) { if (!same(r[f], m[f][1 - to])) throw Error(`${k} ${id}.${f} is not as it was`); if (m[f][to] === undefined) delete r[f]; else r[f] = m[f][to]; }
            list[i] = r;
        }
        if (t.order) list = [...list.slice(0, t.from), ...t.order[to].map((id) => list[places.get(id)])];
        out[k] = list;
    }
    return out;
}

// ── Encodings ──
const ID = /^(.*_)([a-j]?)([0-9a-z]+)$/s;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => (v | 0) === v && !Object.is(v, -0);
/** Columns from any list of records. `ref` gives the place of a text that is an id, in one list for the whole part. */
function columns(ref) {
    const ints = (list) => { let last = 0; return list.map((v) => { const d = v - last; last = v; return d; }); };
    function column(list) {
        if (list.includes(undefined)) { const at = [], v = []; list.forEach((x, i) => { if (x !== undefined) { at.push(i); v.push(x); } }); return { at: ints(at), ...column(v) }; }
        const every = (f) => list.length > 0 && list.every(f);
        if (every(isObject)) { const c = new Map(); list.forEach((o, i) => { for (const k in o) { let v = c.get(k); if (!v) c.set(k, v = new Array(list.length).fill(undefined)); v[i] = o[k]; } }); return { k: 's', c: Object.fromEntries([...c].map(([k, v]) => [k, column(v)])) }; }
        if (every(Array.isArray)) { const w = list[0].length, flat = list.flat(); return w && list.every((v) => v.length === w) ? { k: 'w', w, v: column(flat) } : { k: 'l', n: ints(list.map((v) => v.length)), v: column(flat) }; }
        if (every((v) => typeof v === 'string')) {
            if (list.every((v) => ID.test(v))) return { k: 'r', v: ints(list.map(ref)) };
            const d = new Map(); return { k: 't', v: list.map((s) => { let n = d.get(s); if (n === undefined) d.set(s, n = d.size); return n; }), d: [...d.keys()] };
        }
        if (every(isInt)) return { k: 'i', v: list };
        if (every((v) => typeof v === 'number')) return { k: 'f', v: list };
        return { k: 'a', v: list };
    }
    return column;
}
/** A list of rows { table: [...] } as tables with one list of ids. Sizes only depend on it; `unpackTables` proves that nothing is lost. */
export function packTables(rows) {
    const place = new Map(), list = [], ref = (s) => { let n = place.get(s); if (n === undefined) { place.set(s, n = list.length); list.push(s); } return n; }, column = columns(ref);
    const out = {}; for (const k in rows) out[k] = { n: rows[k].length, c: column(rows[k]) };
    const tags = new Map(), m = list.map((s) => ID.exec(s)); let last = 0;
    return { t: out, tags: m.map((x) => { const t = x[1]; let n = tags.get(t); if (n === undefined) tags.set(t, n = tags.size); return n; }), ids: m.map((x) => { const v = parseInt(x[3], 36), plain = counter(v) === x[2] + x[3], d = plain ? v - last : x[2] + x[3]; if (plain) last = v; return d; }), names: [...tags.keys()] };
}
const counter = (n) => { const d = n.toString(36); return String.fromCharCode(96 + d.length) + d; };
export function unpackTables(p) {
    let last = 0; const ids = p.ids.map((d, i) => p.names[p.tags[i]] + (typeof d === 'number' ? counter(last += d) : d));
    const sum = (a) => { let l = 0; return a.map((d) => (l += d)); };
    const un = (c, n) => {
        if (c.at) { const at = sum(c.at), v = un({ ...c, at: undefined }, at.length), out = new Array(n).fill(undefined); at.forEach((i, j) => { out[i] = v[j]; }); return out; }
        switch (c.k) {
            case 's': { const out = Array.from({ length: n }, () => ({})); for (const k in c.c) un(c.c[k], n).forEach((v, i) => { if (v !== undefined) out[i][k] = v; }); return out; }
            case 'w': { const f = un(c.v, n * c.w); return Array.from({ length: n }, (_, i) => f.slice(i * c.w, (i + 1) * c.w)); }
            case 'l': { const len = sum(c.n); let all = 0; for (const x of len) all += x; const f = un(c.v, all); let p = 0; return len.map((x) => f.slice(p, (p += x))); }
            case 'r': return sum(c.v).map((i) => ids[i]);
            case 't': return c.v.map((i) => c.d[i]);
            default: return c.v;
        }
    };
    return Object.fromEntries(Object.entries(p.t).map(([k, { n, c }]) => [k, un(c, n)]));
}
/** The differences of several steps as rows, one table for each kind of change and of record. `sides`: 'both', or 'back' for only what undo needs. */
export function rowsOf(diffs, sides = 'both') {
    const rows = {}, put = (k, v) => (rows[k] ??= []).push(v);
    diffs.forEach((d, s) => {
        for (const k in d) {
            const t = d[k];
            if (t.value) { put(`v:${k}`, { s, b: [t.value[0] ?? null], ...(sides === 'both' && { a: [t.value[1] ?? null] }), h: [t.value[0] === undefined ? 0 : 1, t.value[1] === undefined ? 0 : 1] }); continue; }
            for (const [i, r] of t.added) put(`+${k}`, sides === 'both' ? { s, i, r } : { s, i, r: { id: r.id } });
            for (const [i, r] of t.removed) put(`-${k}`, { s, i, r });
            for (const [id, m] of t.changed) { const b = {}, a = {}; for (const f in m) { if (m[f][0] !== undefined) b[f] = m[f][0]; if (m[f][1] !== undefined) a[f] = m[f][1]; } put(`~${k}`, sides === 'both' ? { s, id, b, a } : { s, id, b, ...(Object.keys(a).some((f) => !(f in b)) && { x: Object.keys(a).filter((f) => !(f in b)) }) }); }
            if (t.order) put(`o${k}`, { s, from: t.from, b: t.order[0], a: t.order[1] });
        }
    });
    return rows;
}
/** And back, from rows with both sides. */
export function diffsOf(rows, n) {
    const out = Array.from({ length: n }, () => ({})), at = (s, k) => (out[s][k] ??= { added: [], removed: [], changed: [] });
    for (const key in rows) for (const r of rows[key]) {
        const k = key.slice(key.startsWith('v:') ? 2 : 1);
        if (key.startsWith('v:')) out[r.s][k] = { value: [r.h[0] ? r.b[0] : undefined, r.h[1] ? r.a[0] : undefined] };
        else if (key[0] === '+') at(r.s, k).added.push([r.i, r.r]);
        else if (key[0] === '-') at(r.s, k).removed.push([r.i, r.r]);
        else if (key[0] === '~') at(r.s, k).changed.push([r.id, Object.fromEntries([...new Set([...Object.keys(r.b), ...Object.keys(r.a)])].map((f) => [f, [r.b[f], r.a[f]]]))]);
        else Object.assign(at(r.s, k), { order: [r.b, r.a], from: r.from });
    }
    return out;
}
export const packDiffs = (diffs, sides) => encode(packTables(rowsOf(diffs, sides)));
export const unpackDiffs = (bytes, n) => diffsOf(unpackTables(decode(bytes)), n);
export const packVersion = (v) => encode(packTables(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, isTable(x) ? x : [{ v: [x] }]]))));
export const unpackVersion = (b) => Object.fromEntries(Object.entries(unpackTables(decode(b))).map(([k, x]) => [k, x.length === 1 && 'v' in x[0] && !('id' in x[0]) ? x[0].v[0] : x]));
export const median = (list, p = 0.5) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
