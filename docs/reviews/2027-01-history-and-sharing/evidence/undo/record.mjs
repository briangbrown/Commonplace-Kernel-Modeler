// Plays a list of steps through the application's core and records every version that a step leaves.
// A record: { label, do, ok, ms, back, command, before/after per definition, doc }.
import { patched } from '../patched.mjs';
import { diff } from './lib.mjs';
import v8 from 'node:v8'; import zlib from 'node:zlib'; import fs from 'node:fs';
const app = patched({ quick: true }), { createCore } = await app('tests/core/seam.mjs'), { K } = await app('src/packages.ts'), { make, Table } = await app('tests/random/steps.mjs'), { generateLong } = await app('tests/random/generate.mjs');
export { K, createCore, generateLong };
/** A definition as it is saved: the kernel's tables, and the colors that the application keeps beside them, as one more table. */
export function versionOf(part) { const { mesh } = K.saveModel(part.model); return { ...mesh, colors: [...part.colors].map(([id, color]) => ({ id, color })) }; }
export function docOf(raw) {
    return { insts: raw.doc.insts.map((i) => ({ id: i.id, defId: i.defId, matrix: [...i.matrix.elements] })), defs: [...raw.doc.defs.values()].map((d) => ({ id: d.id, name: d.name })), units: raw.state.units };
}
function cached(core) { // as play.mjs: reading takes longer than most edits
    const known = new Map(), read = (n) => (d = '') => { const k = n + d; if (!known.has(k)) known.set(k, core[n](d || undefined)); return known.get(k); };
    const change = (n) => (...a) => { known.clear(); return core[n](...a); };
    return { ...core, ...Object.fromEntries(['read', 'faces', 'edges'].map((n) => [n, read(n)])), ...Object.fromEntries(['run', 'undo', 'redo', 'open'].map((n) => [n, change(n)])) };
}
const EMPTY = { vertices: [], halfEdges: [], faces: [], carriers: [], carrierOfFace: [], carrierOfHalfEdge: [], colors: [] };
export async function record(steps, { onStep = null, quiet = false } = {}) {
    const core = cached(await createCore()), { raw } = core, commands = [];
    const run = core.run; core.run = (name, a = {}) => { commands.push({ type: name, ...a }); return run(name, a); };
    const table = new Table(core), now = new Map([['root', versionOf(raw.doc.root)]]); let doc = docOf(raw);
    const out = [], refused = [];
    const { warn, error } = console; if (quiet) console.warn = console.error = () => {};
    const look = (step, ok, ms, message) => {
        const defs = [], parts = new Map([['root', raw.doc.root], ...[...raw.doc.defs].map(([id, d]) => [id, d.part])]);
        for (const [id, part] of parts) { const was = now.get(id) ?? EMPTY, v = versionOf(part), d = diff(was, v); if (d || !now.has(id)) { defs.push({ id, isNew: !now.has(id), after: v, diff: d ?? {}, faces: v.faces.length }); now.set(id, v); } }
        for (const id of [...now.keys()]) if (!parts.has(id)) { defs.push({ id, gone: true, diff: diff(now.get(id), EMPTY) ?? {}, before: now.get(id), faces: 0 }); now.delete(id); }
        const next = docOf(raw), dd = diff(doc, next); doc = next;
        if (!defs.length && !dd) return refused.push([step.do, message]);
        out.push({ do: step.do, ok, ms, defs, doc: dd, whole: next, command: commands.splice(0), total: [...now.values()].reduce((n, v) => n + v.faces.length, 0) });
    };
    for (const step of steps) {
        commands.length = 0;
        if (step.do === 'undo' || step.do === 'redo') {
            table.pushed = null;
            for (let i = 0; i < step.times; i++) { const t = performance.now(), r = await core[step.do](); if (!r.ok) break; look(step, true, performance.now() - t, r.message); }
            continue;
        }
        const t = performance.now(); let r; try { r = await make(table, step); } catch (e) { r = { ok: false, message: 'threw ' + e.message }; }
        if (r.ok && step.do === 'rectangle' && step.then) table.drawn = r.value.faces.at(-1);
        look(step, r.ok, performance.now() - t, r.message); onStep?.(out.at(-1), core);
    }
    Object.assign(console, { warn, error });
    return { out, refused, core };
}
export const store = (file, data) => fs.writeFileSync(file, zlib.deflateRawSync(v8.serialize(data), { level: 3 }));
export const load = (file) => v8.deserialize(zlib.inflateRawSync(fs.readFileSync(file)));
