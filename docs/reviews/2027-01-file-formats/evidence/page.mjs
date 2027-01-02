// What a browser does for check.mjs, times.mjs and stream.mjs, in a worker of its own. browser.mjs starts it.
import { each, inflate, read, refusesMore, sha256, toHex, write } from './archive.mjs';
import { packDisplay, unpackDisplay } from './display.mjs';
import { fromText, toText } from './text.mjs';

/** Where two records differ, by Object.is, or null. Members that are undefined count as missing. */
export function differs(a, b, path = '') {
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b) ? null : `${path}: ${a} and ${b}`;
    const names = Object.keys(a).filter((name) => a[name] !== undefined);
    if (Array.isArray(a) !== Array.isArray(b) || a.length !== b.length || names.length !== Object.keys(b).filter((name) => b[name] !== undefined).length) return `${path}: other members`;
    for (const name of names) { const found = Object.hasOwn(b, name) ? differs(a[name], b[name], `${path}/${name}`) : `${path}/${name} is missing`; if (found) return found; }
    return null;
}
const get = async (path) => { const answer = await fetch(path); if (!answer.ok) throw Error(`${path}: ${answer.status}`); return answer; };
const bytesOf = async (path) => new Uint8Array(await (await get(path)).arrayBuffer());
const hashOf = async (bytes) => toHex(await sha256(bytes));
const textHash = (text) => hashOf(new TextEncoder().encode(text));
const now = () => performance.now();
async function startKernel() { const K = await import('./kernel.js'); await K.loadKernel(); return K; }
const loadInto = (K, content) => K.loadModel({ format: 'commonplace-kernel-mesh', formatVersion: content.kernelFormat, mesh: content.mesh }, { tolerances: 'keep' }).model;

const tasks = {
    /** Reads a file and its text, and writes both again. */
    async exact({ name, draw }) {
        const bytes = await bytesOf(`files/${name}`), file = await read(bytes), again = await write(file), text = await (await get(`texts/${name}`)).text(), twin = fromText(text), fromTwin = await write(twin);
        const own = new Uint8Array(await new Blob(again.parts).arrayBuffer()), out = {
            differs: differs(twin.document, file.document) ?? differs(twin.contents, file.contents),
            hash: again.sha256, hashOfTwin: fromTwin.sha256, text: await textHash(toText(file)),
            sameFile: own.length === bytes.length && own.every((x, i) => x === bytes[i]), bytes: own.length, drawn: 0, drawnAlike: 0,
        };
        if (draw) {
            const K = await startKernel();
            for (const label in file.contents) {
                const { mesh } = file.contents[label], part = packDisplay(mesh, K.tessellate(loadInto(K, file.contents[label])).frame({ curvature: false, faceDebug: false }));
                if (part) out.drawn++;
                if (part && !differs(part, file.displays[label] ?? null)) out.drawnAlike++;
            }
        }
        return out;
    },
    /** Opens a file: when the document record is read, when the first definition, half of the instances and all can be drawn, and
     *  when everything is read and checked. */
    async open({ name, from, draw = true }) {
        const blob = from === 'blob' ? await (await get(`files/${name}`)).blob() : null, t0 = now(), ms = {}, drawings = [];
        let shown = new Map(), all = 0, seen = 0;
        const on = {
            document(document) {
                ms.document = now() - t0;
                const byLabel = (id) => document.definitions[id].version;
                shown = new Map([[byLabel(document.root), 1]]);
                for (const { definition } of Object.values(document.instances)) shown.set(byLabel(definition), (shown.get(byLabel(definition)) ?? 0) + 1);
                for (const n of shown.values()) all += n;
            },
            content(label, content, part) {
                drawings.push(unpackDisplay(part, content.mesh));
                ms.first ??= now() - t0;
                seen += shown.get(label) ?? 0;
                if (seen >= all / 2) ms.half ??= now() - t0;
                ms.all = now() - t0;
            },
        };
        const file = await read(blob ?? (await get(`files/${name}`)).body, draw ? { on } : {});
        ms.end = now() - t0;
        return { ms, contents: Object.keys(file.contents).length, drawn: drawings.length };
    },
    /** Opens a file of today's design: entries of sorted JSON, each deflated. Its pictures need the kernel. */
    async today({ name, from }) {
        const blob = from === 'blob' ? await (await get(`today/${name}`)).blob() : null, t0 = now(), ms = {};
        const all = blob ? await blob.arrayBuffer() : await (await get(`today/${name}`)).arrayBuffer(), view = new DataView(all), parts = [];
        for (let i = 0, n = view.getUint32(0, true), at = 4 + 8 * n; i < n; i++) { const length = view.getUint32(4 + 8 * i, true); parts.push([new Uint8Array(all, at, length), view.getUint32(8 + 8 * i, true)]); at += length; }
        const use = async ([packed, size]) => { const bytes = await inflate(packed, size); await sha256(bytes); return JSON.parse(new TextDecoder().decode(bytes)); };
        const records = [await use(parts[0])];
        ms.document = now() - t0;
        records.push(...(await each(parts.slice(1), use)));
        ms.end = now() - t0;
        return { ms, contents: records.length - 1 };
    },
    /** The kernel's part: start, load, validate and first drawing of all definitions. */
    async kernel({ name }) {
        const file = await read(await bytesOf(`files/${name}`)), contents = Object.values(file.contents), ms = {}, t0 = now(), K = await startKernel();
        ms.start = now() - t0;
        const step = (what, work) => { const t = now(), out = work(); ms[what] = now() - t; return out; };
        const models = step('load', () => contents.map((content) => loadInto(K, content)));
        step('validate', () => models.forEach((m) => K.validate(m)));
        const frames = step('draw', () => models.map((m) => K.tessellate(m).frame({ curvature: false, faceDebug: false })));
        step('parts', () => contents.forEach((content, i) => packDisplay(content.mesh, frames[i])));
        return { ms };
    },
    /** Saves everything, then again with the largest or another definition changed and the other entries kept. */
    async save({ name }) {
        const file = await read(await bytesOf(`files/${name}`)), labels = Object.keys(file.contents).sort((a, b) => file.contents[b].mesh.faces.length - file.contents[a].mesh.faces.length), ms = {}, kept = new Map();
        const time = async (what, work) => { const t = now(); await work(); ms[what] = now() - t; };
        await time('all', () => write(file, kept));
        for (const [what, label] of [['small', labels[labels.length >> 1]], ['large', labels[0]]]) { kept.delete(label); await time(what, () => write(file, kept)); }
        await time('none', () => write(file, kept));
        await time('text', () => toText(file));
        return { ms, faces: [labels[labels.length >> 1], labels[0]].map((label) => file.contents[label].mesh.faces.length) };
    },
    strict: () => refusesMore(),
    /** Only loads, so that the memory of a page that does nothing is known. */
    async nothing() { return {}; },
};
if (typeof WorkerGlobalScope === 'function') onmessage = async ({ data: { task, args } }) => { try { postMessage({ done: await tasks[task](args) }); } catch (e) { postMessage({ failed: `${e.message}\n${e.stack}` }); } };
