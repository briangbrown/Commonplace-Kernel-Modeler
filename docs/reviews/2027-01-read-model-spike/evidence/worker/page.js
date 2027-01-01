// The page of the trial. It keeps a copy of each read model, and patches it with what arrives. `?on=page` runs the core here
// instead of in a worker, and `&vendor` loads vendor.js on the page too. run.mjs calls `window.trial`.
import { apply, differences, LAST_DIGITS } from '../read-model.mjs';
import { pick } from '../pick.mjs';

const clock = () => performance.timeOrigin + performance.now();
const copies = new Map(), asked = new Map(), refusals = [];
const state = { changes: 0, patches: 0, compared: 0, different: [], preview: 0, large: null };
let next = 0, send = null, ready = null;
const started = new Promise((done) => { ready = done; });
// What the policy refuses on the page. worker.js tells what it refuses there.
addEventListener('securitypolicyviolation', (e) => refusals.push(`on the page, ${e.violatedDirective}: ${e.blockedURI}`));
const keyOf = (document, definition) => `${document} ${definition}`;

const on = {
    ready: ({ loadKernel }) => ready({ loadKernel, at: performance.now() }),
    changed({ document, models, patches, gone, afresh = [] }) {
        state.changes++;
        for (const d of gone) copies.delete(keyOf(document, d));
        for (const [d, model] of models) copies.set(keyOf(document, d), model);
        for (const patch of patches) { apply(copies.get(keyOf(document, patch.definition)), patch); state.patches++; }
        for (const [d, records] of afresh) { state.compared++; for (const { kind, id } of differences(copies.get(keyOf(document, d)), records, LAST_DIGITS)) state.different.push(`${kind} ${id}`); }
    },
    refused: ({ what }) => { refusals.push(what); },
    preview: ({ faces }) => { state.preview += faces.length; },
    answer({ id, value, error, sent }, arrived) { const { done, failed } = asked.get(id); asked.delete(id); if (error) failed(new Error(error)); else done({ value, arrival: arrived - sent }); },
};
/** Reading `data` is part of the arrival: a browser can leave the copying until then. */
const receive = (data) => { const arrived = clock(); on[data.type](data, arrived); };

const ask = (job, args = {}) => new Promise((done, failed) => { asked.set(++next, { done, failed }); send({ id: next, job, ...args }); });
if (new URLSearchParams(location.search).get('on') === 'page') {
    const { core } = await import('./core.js');
    const waiting = [];
    send = (message) => waiting.push(message);
    const answer = await core(receive);
    send = answer;
    for (const message of waiting) answer(message);
} else {
    const worker = new Worker('./worker.js', { type: 'module' });
    worker.onmessage = (e) => receive(e.data);
    worker.onerror = (e) => refusals.push(e.message ?? 'The worker failed.');
    send = (message) => worker.postMessage(message);
}

if (new URLSearchParams(location.search).has('vendor')) window.vendor = await import('./vendor.js'); // as a page that draws with what is bundled there

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
window.trial = {
    started,
    state: () => ({ ...state, large: undefined, refusals, copies: copies.size }),
    ask: async (job, args) => { const { value, arrival } = await ask(job, args); return { value, arrival }; },
    forget: () => { copies.clear(); state.large = null; },
    async ping(times) {
        const taken = [];
        for (let i = 0; i < times; i++) { const from = performance.now(); await ask('ping'); taken.push(performance.now() - from); }
        return median(taken);
    },
    async load(name) {
        const from = performance.now(), { value: { model, ...told }, arrival } = await ask('load', { name });
        state.large = { version: '0', ...model };
        return { ...told, arrival, all: performance.now() - from };
    },
    /** `times` pushes, each undone and made again, and as many lines across a face, each undone. The first of each kind is left out. */
    async steps(times) {
        const kinds = ['push', 'undo of the push', 'redo of the push', 'line', 'undo of the line'], seen = Object.fromEntries(kinds.map((k) => [k, []]));
        for (let index = 0; index < times; index++)
            for (const kind of kinds) {
                const { value: { patch, ...told }, arrival } = await ask('step', { kind, index }), from = performance.now();
                apply(state.large, patch);
                const named = ['faces', 'edges', 'vertices', 'bodies'].map((k) => patch[k].set.length + patch[k].remove.length);
                if (index) seen[kind].push({ ...told, arrival, apply: performance.now() - from, named: named.reduce((a, b) => a + b) });
            }
        return Object.fromEntries(Object.entries(seen).map(([kind, list]) => [kind, Object.fromEntries(['kernel', 'frame', 'bodies', 'compare', 'arrival', 'apply', 'listed', 'named'].map((k) => [k, median(list.map((s) => s[k]))]))]));
    },
    async previews(times) {
        const list = [];
        for (let index = 0; index < times; index++) { const { value, arrival } = await ask('preview', { index }); if (index) list.push({ kernel: value.kernel, frame: value.frame, compare: value.compare, arrival, faces: value.faces.length }); }
        return Object.fromEntries(['kernel', 'frame', 'compare', 'arrival', 'faces'].map((k) => [k, median(list.map((s) => s[k]))]));
    },
    /** Whether the copy equals one that is built afresh, and how long a pick takes here and in the kernel. */
    async check(rays) {
        const { value } = await ask('afresh'), off = differences(state.large, value, LAST_DIGITS).length, from = performance.now();
        const mine = rays.map(([o, d]) => pick(state.large, o, d)?.face ?? null), each = (performance.now() - from) / rays.length;
        const { value: theirs } = await ask('pick', { rays });
        return { off, page: each, kernel: theirs.each, sameFace: mine.filter((id, i) => id === theirs.hits[i]).length, rays: rays.length };
    },
};
