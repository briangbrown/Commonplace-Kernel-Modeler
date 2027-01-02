// Turns a definition into tables and back, by rules that need no list of known members: every member becomes a column, known or not.
// Column forms (the first that holds for all present values is taken, so equal data gives equal columns):
//   { k:'s', c:{member: column} }                    every value is an object
//   { k:'w', w, v:column }                           every value is a list of w numbers; v holds them end to end
//   { k:'l', n:ints, v:column }                      every value is a list; n holds the lengths, v the items end to end
//   { k:'r', v:ints }                                every value is text that stands in the list of ids: its place there
//   { k:'t', d:[text...], v:ints }                   text, each once in order of first use, and the places
//   { k:'i', v:ints }   { k:'f', v:Float64Array }    whole numbers of 32 bits; any other numbers
//   { k:'b', v:ints }                                true and false
//   { k:'a', v:[...] }                               anything else, as it is
// A column with gaps also has `at`: the rows that have a value. `p:1` marks ints stored as the difference to the one before.
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => (v | 0) === v && !Object.is(v, -0);
const ID = /^(.*_)([1-9a-z][0-9a-z]{0,5}|0)$/s;
export function packer({ delta = true, splitIds = true, sortIds = false, narrow = false, lists = '' } = {}) { // lists: 'i' whole numbers, 'if' all numbers as plain lists
    const ints = (list, first = 0) => {
        const a = new Int32Array(list.length);
        if (delta) { let last = first; for (let i = 0; i < a.length; i++) { a[i] = list[i] - last; last = list[i]; } } else a.set(list);
        if (lists) return Array.from(a);
        if (narrow) { let fits = true; for (let i = 0; i < a.length && fits; i++) fits = a[i] === (a[i] << 16) >> 16; if (fits) return Int16Array.from(a); }
        return a;
    };
    const unints = (a) => { const out = new Array(a.length); if (delta) { let last = 0; for (let i = 0; i < a.length; i++) out[i] = last = (last + a[i]) | 0; } else for (let i = 0; i < a.length; i++) out[i] = a[i]; return out; };
    function column(list, place) {
        const gaps = list.includes(undefined);
        if (gaps) { const at = [], v = []; for (let i = 0; i < list.length; i++) if (list[i] !== undefined) { at.push(i); v.push(list[i]); } return { at: ints(at), ...column(v, place) }; }
        let all = 31; // object, list, text, number, boolean
        for (let i = 0; i < list.length && all; i++) { const v = list[i], t = typeof v; all &= t === 'string' ? 4 : t === 'number' ? 8 : t === 'boolean' ? 16 : Array.isArray(v) ? 2 : v === null ? 0 : 1; }
        if (!list.length || !all) return { k: 'a', v: list };
        if (all & 1) return struct(list, place);
        if (all & 2) {
            const w = list[0].length; let same = w > 0; const flat = [];
            for (const v of list) { same &&= v.length === w; for (const x of v) flat.push(x); }
            return same && flat.every((x) => typeof x === 'number') ? { k: 'w', w, v: column(flat, place) } : { k: 'l', n: ints(list.map((v) => v.length)), v: column(flat, place) };
        }
        if (all & 4) {
            const places = new Array(list.length); let i = 0;
            for (; i < list.length; i++) { const p = place.get(list[i]); if (p === undefined) break; places[i] = p; }
            if (i === list.length) return { k: 'r', v: ints(places) };
            const d = new Map(); return { k: 't', v: ints(list.map((s) => { let n = d.get(s); if (n === undefined) d.set(s, n = d.size); return n; })), d: [...d.keys()] };
        }
        if (all & 8) return list.every(isInt) ? { k: 'i', v: lists ? list : delta ? Int32Array.from(list) : ints(list) } : { k: 'f', v: lists === 'if' ? list : Float64Array.from(list) };
        return { k: 'b', v: lists ? list.map(Number) : Uint8Array.from(list, Number) };
    }
    function struct(list, place) {
        const c = new Map();
        for (let i = 0; i < list.length; i++) { const o = list[i]; for (const k in o) { let v = c.get(k); if (!v) c.set(k, v = new Array(list.length).fill(undefined)); v[i] = o[k]; } }
        return { k: 's', c: Object.fromEntries([...c].map(([k, v]) => [k, column(v, place)])) };
    }
    function uncolumn(col, n) {
        if (col.at) { const at = unints(col.at), v = uncolumn({ ...col, at: undefined }, at.length), out = new Array(n).fill(undefined); for (let i = 0; i < at.length; i++) out[at[i]] = v[i]; return out; }
        switch (col.k) {
            case 'a': return col.v;
            case 's': { const out = Array.from({ length: n }, () => ({})); for (const k in col.c) { const v = uncolumn(col.c[k], n); for (let i = 0; i < n; i++) if (v[i] !== undefined) out[i][k] = v[i]; } return out; }
            case 'w': { const f = uncolumn(col.v, n * col.w), w = col.w, out = new Array(n); for (let i = 0, p = 0; i < n; i++, p += w) { const a = new Array(w); for (let j = 0; j < w; j++) a[j] = f[p + j]; out[i] = a; } return out; }
            case 'l': { const len = unints(col.n); let all = 0; for (const x of len) all += x; const f = uncolumn(col.v, all), out = new Array(n); for (let i = 0, p = 0; i < n; i++) { out[i] = f.slice(p, p + len[i]); p += len[i]; } return out; }
            case 'r': { const p = unints(col.v), out = new Array(n); for (let i = 0; i < n; i++) out[i] = ids[p[i]]; return out; }
            case 't': return unints(col.v).map((p) => col.d[p]);
            case 'i': return delta ? Array.from(col.v) : unints(col.v);
            case 'f': return Array.from(col.v);
            case 'b': return Array.from(col.v, (b) => b === 1);
        }
        throw Error(`unknown column ${col.k}`);
    }
    let ids;
    return {
        pack(entry) {
            const place = new Map(), tables = Object.keys(entry.mesh).filter((k) => Array.isArray(entry.mesh[k])).sort();
            // vertices, then half-edges, then the rest: fixed by this list, others follow by name
            const order = ['halfEdges', 'vertices', 'faces', ...tables.filter((k) => !['halfEdges', 'vertices', 'faces'].includes(k))].filter((k) => tables.includes(k));
            let list = [];
            for (const k of order) for (const o of entry.mesh[k]) if (isObject(o) && typeof o.id === 'string' && !place.has(o.id)) { place.set(o.id, list.length); list.push(o.id); }
            if (sortIds) { const key = list.map((s) => { const m = ID.exec(s); return [m ? m[1] : s, m ? parseInt(m[2], 36) : -1, s]; }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]); list = key.map((k) => k[2]); list.forEach((s, i) => place.set(s, i)); }
            const out = { kernelFormat: entry.kernelFormat, mesh: {}, n: {}, ids: null };
            if (splitIds) {
                const m = list.map((s) => ID.exec(s));
                if (m.every(Boolean)) { const d = new Map(), p = m.map((x) => { let n = d.get(x[1]); if (n === undefined) d.set(x[1], n = d.size); return n; }); out.ids = { k: 'n', d: [...d.keys()], p: ints(p), v: ints(m.map((x) => parseInt(x[2], 36))) }; }
            }
            out.ids ??= { k: 'a', v: list };
            for (const k in entry.mesh) { const v = entry.mesh[k]; if (Array.isArray(v)) { out.mesh[k] = column(v, place); out.n[k] = v.length; } else out.mesh[k] = { k: 'x', v }; }
            for (const k in entry) if (k !== 'mesh' && k !== 'kernelFormat') { const at = Object.keys(entry[k]).sort(); out[k] = { at: column(at, place), v: column(at.map((i) => entry[k][i]), place), n: at.length }; } // faces, edges
            return out;
        },
        unpack(t) {
            if (t.ids.k === 'n') { const p = unints(t.ids.p), v = unints(t.ids.v), d = t.ids.d; ids = new Array(v.length); for (let i = 0; i < v.length; i++) ids[i] = d[p[i]] + v[i].toString(36); } else ids = t.ids.v;
            const out = { kernelFormat: t.kernelFormat, mesh: {} };
            for (const k in t.mesh) out.mesh[k] = t.mesh[k].k === 'x' ? t.mesh[k].v : uncolumn(t.mesh[k], t.n[k]);
            for (const k in t) if (!['mesh', 'kernelFormat', 'n', 'ids'].includes(k)) { const at = uncolumn(t[k].at, t[k].n), v = uncolumn(t[k].v, t[k].n); out[k] = Object.fromEntries(at.map((id, i) => [id, v[i]])); }
            return out;
        },
    };
}
