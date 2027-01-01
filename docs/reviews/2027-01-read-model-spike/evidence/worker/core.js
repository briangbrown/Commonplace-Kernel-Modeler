// The core of the trial: the operations of the application, the kernel and the read models, without a page. It runs in a
// browser worker (worker.js), or on the page itself to compare the two. The names `shown` and `tests/core/seam.mjs` are
// explained in bundle.mjs.
import { ft, level } from '../../../../../tests/core/helpers.mjs';
import { createCore } from '../../../../../tests/core/seam.mjs';
import { generate } from '../../../../../tests/random/generate.mjs';
import { play } from '../../../../../tests/random/play.mjs';
import { K } from '../../../../../vendor.js';
import { build, same, sizeOf, Source } from '../read-model.mjs';

const OPTIONS = { curvature: false, faceDebug: false };
const clock = () => performance.timeOrigin + performance.now();
const timed = (work) => { const from = performance.now(), value = work(); return [performance.now() - from, value]; };
const must = (r) => { if (!r?.ok) throw new Error(r?.message ?? r?.error?.message ?? 'refused'); return r; };

export async function core(post) {
    const began = performance.now();
    await K.loadKernel();
    const loadKernel = performance.now() - began, documents = new Map();
    let checked = false;

    /** After every edit, undo and redo: one message with a patch, or a first read model, for each definition that is new or changed. */
    globalThis.shown = (doc) => {
        if (!documents.has(doc)) documents.set(doc, { id: documents.size, sources: new Map() });
        const { id, sources } = documents.get(doc), message = { type: 'changed', document: id, models: [], patches: [], gone: [] };
        const models = new Map([['root', doc.root.model], ...[...doc.defs].map(([d, { part }]) => [d, part.model])]);
        for (const d of sources.keys()) if (!models.has(d)) { sources.delete(d); message.gone.push(d); }
        for (const [d, model] of models) {
            if (sources.has(d)) message.patches.push(sources.get(d).step(undefined, model));
            else { sources.set(d, new Source(K, model, { definition: d })); message.models.push([d, { version: '0', ...sources.get(d).records }]); }
        }
        if (checked) message.afresh = [...models].map(([d, model]) => [d, build(K, model)]); // the page compares its copies with it
        post({ ...message, sent: clock() });
    };

    /** One large model without the application around it, to measure. Loaded from what Node built. */
    let large = null;
    const jobs = {
        ping: () => null,
        /** Two things that the site's policy forbids, to see that a refusal is told. True for each that was refused. */
        async forbidden() {
            const refused = [];
            try { new Function('return 1')(); refused.push(false); } catch { refused.push(true); }
            await fetch('http://127.0.0.1:1/').then(() => refused.push(false), () => refused.push(true));
            return refused;
        },
        /** Random edits with undo and redo, as tests/random plays them. `check`: every state goes along, built afresh. */
        async random({ seeds, check }) {
            checked = check;
            const counts = { steps: 0, failures: [] };
            for (const seed of seeds) { const { done, failure } = await play(generate(seed)); counts.steps += done.filter((d) => d.ok).length; if (failure) counts.failures.push(`${seed}: ${failure.message}`); }
            checked = false;
            return counts;
        },
        /** A rectangle, a push, an inset, a group, undo and redo, each asked for by itself, and a preview before the push. */
        async edits() {
            checked = true;
            const app = await createCore(), said = [];
            const ask = async (name, work) => { const r = must(await work()); said.push(name); return r.value; };
            const { faces: [face] } = await ask('rectangle', () => app.run('rectangle', { corners: level(0, 0, 10, 8) }));
            const model = [...documents.keys()].at(-1).root.model, before = JSON.stringify(K.saveModel(model).mesh);
            const up = app.faces()[0].normal[2], [distance] = ft(3 * up);
            const preview = must(await K.offset(model, { mode: 'push', faceIds: [face], distance }, { dryRun: true })).value.frame;
            const changedNothing = JSON.stringify(K.saveModel(model).mesh) === before;
            post({ type: 'preview', faces: preview.faces.map((f) => ({ id: f.face.id, positions: f.positions, normals: f.normals })) });
            await ask('push', () => app.run('push', { face, distance }));
            const drawn = K.tessellate(model).frame(OPTIONS);
            const asCommitted = preview.faces.length === drawn.faces.length && preview.faces.every((f) => drawn.faces.some((g) => same(f.positions, g.positions)));
            await ask('undo', app.undo);
            await ask('redo', app.redo);
            const top = app.faces().find((f) => f.normal[2] > 0.99 && f.outline[0][2] > 0.1) ?? app.faces()[0];
            await ask('inset', () => app.run('inset', { face: top.id, distance: ft(1)[0] }));
            const { instance } = await ask('makeGroup', () => app.run('makeGroup', { faces: app.faces().map((f) => f.id) }));
            await ask('erase', () => app.run('erase', { instances: [instance] }));
            for (let i = 0; i < 5; i++) await ask('undo', app.undo);
            for (let i = 0; i < 5; i++) await ask('redo', app.redo);
            checked = false;
            return { said, preview: { changedNothing, asCommitted }, definitions: app.read().definitions.length };
        },
        async sample() {
            must(await (await createCore()).openSample());
            const { sources } = [...documents.values()].at(-1), records = [...sources.values()].map((s) => s.records), size = records.map(sizeOf);
            return { faces: records.reduce((n, r) => n + r.faces.size, 0), arrays: size.reduce((n, s) => n + s.arrays, 0), rest: size.reduce((n, s) => n + s.rest, 0) };
        },
        async load({ name }) {
            const saved = await (await fetch(`./models/${name}.json`)).json();
            const { ok, model } = K.loadModel(saved);
            if (ok === false) throw new Error(`${name} was refused`);
            const [frame, first] = timed(() => K.tessellate(model).frame(OPTIONS)), [records, built] = timed(() => build(K, model, first));
            large = { model, source: new Source(K, model), tops: [] };
            const q = K.query(model);
            for (const id of q.faceIds()) { const f = q.face(id); if (f.flat && f.normal[2] > 0.99) large.tops.push(id); }
            return { frame, records, ...q.counts(), ...sizeOf(built), model: built };
        },
        /** One edit, undo or redo of the large model: what each part takes, and the patch. */
        async step({ kind, index }) {
            const { model, source, tops } = large, top = tops[(index * 37) % tops.length];
            let edit = () => (kind.startsWith('undo') ? K.undo(model) : K.redo(model));
            if (kind === 'push') edit = async () => must(await K.offset(model, { mode: 'push', faceIds: [top], distance: 0.1 }));
            if (kind === 'line') { // within a top face
                const p = source.records.faces.get(top).positions, [x, y, z] = [0, 1, 2].map((k) => { const all = p.filter((_, i) => i % 3 === k); return (Math.min(...all) + Math.max(...all)) / 2; });
                edit = async () => must(await K.draw.line(model, { points: [[x - 0.2, y, z], [x + 0.2, y + 0.1, z]] }));
            }
            const from = performance.now();
            await edit();
            const kernel = performance.now() - from, [frame, drawn] = timed(() => K.tessellate(model).frame(OPTIONS)), [bodies] = timed(() => K.query(model).bodies()), [compare, patch] = timed(() => source.step(drawn));
            return { kernel, frame, bodies, compare, listed: drawn.reemittedFaces.length, patch };
        },
        async preview({ index }) {
            const { model, tops } = large, was = new Map(K.tessellate(model).frame(OPTIONS).faces.map((f) => [f.face.id, f])), from = performance.now();
            const r = must(await K.offset(model, { mode: 'push', faceIds: [tops[(index * 37) % tops.length]], distance: 0.1 }, { dryRun: true })), kernel = performance.now() - from;
            const [frame, drawn] = timed(() => { const { faces } = r.value.frame; for (const f of faces) f.positions; return faces; }); // made when it is asked for
            const [compare, faces] = timed(() => drawn.filter((f) => !same(f.positions, was.get(f.face.id)?.positions)).map((f) => ({ id: f.face.id, positions: f.positions, normals: f.normals })));
            return { kernel, frame, compare, faces };
        },
        pick: ({ rays }) => { const q = K.query(large.model), [time, hits] = timed(() => rays.map(([o, d]) => q.pickFace(o, d)?.faceId ?? null)); return { each: time / rays.length, hits }; },
        afresh: () => build(K, large.model.clone()),
    };
    post({ type: 'ready', loadKernel });
    return async ({ id, job, ...args }) => {
        try { const value = await jobs[job](args), sent = clock(); post({ type: 'answer', id, value, sent, posting: null }); }
        catch (e) { post({ type: 'answer', id, error: String(e.stack ?? e) }); }
    };
}
