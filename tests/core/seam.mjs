// The seam of D005: one function that returns the core, so that Node tests need no page.
// Today it loads the document and operations code out of app.js. From D002-5 it returns the real core,
// and the tests stay, so everything it hands out is plain data: no model, no matrix object, no live document.
import fs from 'node:fs';
import vm from 'node:vm';
import { createSession } from '../../src/client/session/index.ts';
import { K, THREE } from '../../src/packages.ts';

const APP = new URL('../../src/app.js', import.meta.url),
    OWN = fs.readFileSync(APP, 'utf8');
const WANTED = {
    1: 'Small helpers',
    2: 'Units',
    3: 'Document',
    4: 'One edit queue, transactions, undo',
    5: 'Operations',
    13: 'The sample building',
};
const NAMES = [
    'Refusal',
    'emptyDocument',
    'parseLength',
    'parseSize',
    'parsePair',
    'parseNumber',
    'formatLength',
    'formatArea',
    'formatVolume',
    'doc',
    'defOf',
    'contextIn',
    'savedText',
    'readDoc',
    'solidsOf',
    'previewPush',
    'history',
    'transact',
    'onDocument',
    'undoAction',
    'redoAction',
    'ops',
    'buildSample',
];

/**
 * What app.js imports, by the names it gives them, so that a function keeps its name here when it moves to a module.
 * @param {string} source
 */
export async function importsOf(source) {
    const found = {},
        statements = [
            ...source.matchAll(/^import\s+(?:\*\s*as\s+(?<all>\w+)|\{(?<some>[^}]*)\})\s*from\s*'(?<from>[^']+)';/gm),
        ];
    if (statements.length !== (source.match(/^import\b/gm) ?? []).length)
        throw new Error(
            "app.js: the seam reads only imports like `import { a, b as c } from '…';` and `import * as d from '…';`",
        );
    for (const { groups } of statements) {
        const { all, some = '', from } = groups,
            module = await import(from.startsWith('.') ? new URL(from, APP).href : from);
        if (all) found[all] = module;
        for (const part of some.split(',').filter((text) => text.trim())) {
            const [name, as = name] = part.trim().split(/\s+as\s+/);
            if (!(name in module)) throw new Error(`app.js: ${from} has no ${name}`);
            found[as] = module[name];
        }
    }
    return found;
}

/** The wanted sections of app.js, with every other line left empty, so that a stack trace gives the real line. */
export function wantedSections(source) {
    const lines = source.split('\n'),
        found = new Map();
    let last = 0,
        current = 0;
    const kept = lines.map((line) => {
        const banner = line.match(/^\/\* ─+ (\d+)\. (.+?) ─+ \*\/$/);
        if (banner) {
            current = Number(banner[1]);
            if (current !== ++last)
                throw new Error(
                    `app.js: the banner of section ${last} is missing: section ${current} follows section ${last - 1}`,
                );
            found.set(current, banner[2]);
        }
        return WANTED[current] ? line : '';
    });
    for (const [number, title] of Object.entries(WANTED)) {
        if (found.get(Number(number)) !== title)
            throw new Error(
                `app.js: section ${number} should be "${title}", but it is ${found.has(Number(number)) ? `"${found.get(Number(number))}"` : 'missing'}`,
            );
    }
    // the section after a wanted one ends it
    if (!found.has(6) || !found.has(14))
        throw new Error('app.js: section 6 or 14 is missing, so the end of section 5 or 13 is unknown');
    return kept;
}

/** The file that the seam cuts its sections out of, as the address of the script that runs. */
export const CUT = APP.href;
/** Which places of it the seam holds, as ones, for the coverage report: the rest is empty there, and did not run. */
export function placesHeld(source) {
    const held = new Uint8Array(source.length),
        whole = source.split('\n');
    let at = 0;
    wantedSections(source).forEach((line, i) => {
        if (line) held.fill(1, at, at + line.length);
        at += whole[i].length + 1;
    });
    return held;
}

function load(source, page) {
    const lines = wantedSections(source),
        whole = source.split('\n');
    lines[0] = "'use strict';"; // as in a module; line 1 is a comment
    // every place stays where it is in app.js, because the coverage report counts by places
    const body = `${lines.map((line, i) => line.padEnd(whole[i].length)).join('\n')}\nreturn { ${NAMES.join(', ')} };`;
    const filename = source === OWN ? APP.href : `${APP.href}?changed`; // the report leaves out what is not the application
    return vm.compileFunction(body, Object.keys(page), { filename })(...Object.values(page));
}

/**
 * A new, empty document with its own undo list. Lengths are meters, matrices are 16 numbers by columns.
 * Edits resolve to `{ ok: true, value, message }`, or to `{ ok: false, message }` when they were refused, with the refusal
 * as data in `error` when the kernel adapter gave it.
 * An error that is not a refusal is thrown. `kernel` stands in for the kernel, for a test that watches how it is used.
 * `source` is the text of another app.js, such as a copy with a seeded defect.
 * @param {{ kernel?: any, source?: string }} [options]
 */
export async function createCore({ kernel = K, source = OWN } = {}) {
    await K.loadKernel();
    let message = '',
        error = null,
        broken = null,
        whole = true;
    const errors = [],
        reported = [];
    const app = load(source, {
        ...(await importsOf(source)),
        K: kernel,
        // tests/core/seam.test.mjs holds the list of these names
        BUILD: null,
        console: {
            error: (e) => {
                errors.push(e);
            },
            warn: (e) => {
                errors.push(e);
            },
        },
        reportError: (e) => {
            reported.push(e.message);
        },
    });
    const { doc, ops, history, onDocument } = app;
    const contextIn = /** @type {(inst: any) => { part: any, inst: any }} */ (app.contextIn),
        { state, selection, select, ctx } = createSession({ doc, contextIn, onDocument });
    // what the page does then: it draws, and it says the words
    onDocument('ended', ({ drawn }) => {
        if (!drawn) return;
        whole = !broken;
        if (broken) throw new Error(broken);
    });
    onDocument('ended', ({ words, refusal }) => {
        message = words;
        error = refusal;
    });

    const vec = (p) => new THREE.Vector3(...p),
        points = (list) => list.map(vec),
        matrix = (m) => new THREE.Matrix4().fromArray(m);
    const known = new Map(); // an operation can also be asked for with an instance that is gone, as a tool or a script can
    const instance = (id) => {
        for (const i of doc.insts) known.set(i.id, i);
        const found = known.get(id);
        if (!found) throw new Error(`No instance ${id}`);
        return found;
    };
    const instances = (ids = []) => ids.map(instance);
    const part = (id) => {
        const found = id === 'root' ? doc.root : doc.defs.get(id)?.part;
        if (!found) throw new Error(`No definition ${id}`);
        return found;
    };

    // What a tool does: it gives an edit an `id`, and a typed value names the edit it `replaces` or `follows`.
    // `correct` replaces the newest step, whichever that is when the edit is asked for.
    const names = ({ id, replaces, follows, correct }) => ({
        id,
        replaces: correct ? history.undo.at(-1)?.id : replaces,
        follows: follows && [follows].flat(),
    });

    /** The operations, asked for in the group that is edited, as the page does. */
    const edit = Object.fromEntries(
        Object.entries(ops).map(([name, run]) => [name, (...rest) => run(ctx().inst, ...rest)]),
    );
    /** Nothing is drawn here, so every document can be shown. */
    const replace = (label, next) => edit.replaceDocument(label, next, { fits() {} });
    const operations = {
        line: (a) => edit.line(points(a.points), a.closed),
        closeChainAsGroup: (a) => edit.closeChainAsGroup(points(a.points), a.edges),
        rectangle: (a) => edit.rectangle(points(a.corners), a.face),
        circle: (a) => edit.circle(vec(a.center), a.radius, vec(a.normal), a.face),
        arc: (a) => edit.arc(vec(a.start), vec(a.end), vec(a.bulge)),
        push: (a) => edit.push(a.face, a.distance, names(a)),
        inset: (a) => edit.inset(a.face, a.distance),
        transform: (a) =>
            edit.transform('Transform', { ids: a.entities, insts: instances(a.instances) }, matrix(a.matrix), {
                copy: !!a.copy,
                ...names(a),
            }),
        arrayCopies: (a) => edit.arrayCopies('Array', a.matrices.length, (k) => matrix(a.matrices[k - 1]), names(a)),
        erase: (a) => edit.erase(a.entities ?? [], instances(a.instances)),
        paint: (a) => edit.paint(a.faces ?? [], a.color, instances(a.instances)),
        makeGroup(a) {
            select(a);
            return edit.makeGroup([...selection.faces], [...selection.edges]);
        },
        makeUnique: (a) => edit.makeUnique(instance(a.instance)),
        rename: (a) => edit.rename(instance(a.instance), a.name),
        removeIfEmpty: (a) => edit.removeIfEmpty(instance(a.instance), () => ctx().inst),
        explode: (a) => edit.explode(instance(a.instance)),
        boolean: (a) => edit.boolean(a.kind, instance(a.instance), instance(a.other)),
        followMe: (a) => edit.followMe(a.path, a.profile),
        new: () => replace('New', app.emptyDocument()),
        // Not an operation of the application, which has none with so many steps: one edit with a kernel step for each
        // line. `between` runs after each, before the edit goes on.
        lines(a) {
            const { part: p, inst } = ctx();
            return app.transact('Lines', inst, async (tx) => {
                for (const line of a.lines) {
                    await tx.k(p, 'drawLine', (m) => K.draw.line(m, { points: line }));
                    await a.between?.();
                }
            });
        },
    };

    async function result(work) {
        message = '';
        error = null;
        const value = await work();
        if (errors.length) throw errors.splice(0)[0];
        if (!value) return { ok: false, message, ...(error && { error: structuredClone(error) }) };
        return {
            ok: true,
            message,
            value:
                value === true
                    ? {}
                    : {
                          ...((value.faces || value.ids) && { faces: [...(value.faces || value.ids)] }),
                          ...(value.halfEdgeIds && { edges: [...value.halfEdgeIds] }),
                          ...(value.inst && { instance: value.inst.id }),
                          ...(value.made && { instances: value.made.map((i) => i.id) }),
                      },
        };
    }

    /** Does `work` while the unit setting is `units`, for a function that reads the setting. */
    function inUnits(units, work) {
        const was = doc.units;
        doc.units = units;
        try {
            return work();
        } finally {
            doc.units = was;
        }
    }
    function typed(read) {
        try {
            return { value: read() };
        } catch (e) {
            if (!(e instanceof app.Refusal)) throw e;
            return { refused: e.message };
        }
    }

    return {
        /**
         * Run one operation. `inside` names the instance whose definition is edited; without it, that is the root.
         * @param {string} name
         * @param {Record<string, any>} [options]
         */
        async run(name, { inside = null, ...args } = {}) {
            if (!operations[name]) throw new Error(`No operation ${name}`);
            state.editInst = inside && instance(inside);
            return result(() => operations[name](args));
        },
        /** What Push/Pull shows while the face is dragged: the same numbers as `read` gives of the definition, and the paint. */
        async preview({ face, distance, inside = null }) {
            const { q, colors, model } = await app.previewPush(contextIn(inside && instance(inside)), face, distance);
            return {
                counts: q.counts(),
                solids: app.solidsOf(q).length,
                volume: q.massProperties()?.volume ?? null,
                problems: K.validate(model).problems.length,
                paint: [...colors.values()].sort(),
            };
        },
        undo: () => result(app.undoAction),
        redo: () => result(app.redoAction),
        /** The labels of the steps that can be undone and redone, oldest first. */
        history: () => ({ undo: history.undo.map((t) => t.label), redo: history.redo.map((t) => t.label) }),

        /** Every definition, whether it is placed or not, and every instance. */
        read: () => ({
            definitions: [['root', { name: 'root', part: doc.root }], ...doc.defs].map(([id, { name, part: p }]) => ({
                id,
                name,
                counts: p.q.counts(),
                bounds: p.q.bounds(),
                volume: p.q.massProperties()?.volume ?? null,
                closed: p.q.bodies().map((b) => b.closed),
                solids: app.solidsOf(p.q).length, // the closed parts of its bodies
                loosePoints: p.q.bodies().filter((b) => !b.edgeIds.length).length, // nobody sees one (workaround 11)
                problems: K.validate(p.model).problems.length,
            })),
            instances: doc.insts.map((i) => ({
                id: i.id,
                definition: i.defId,
                name: app.defOf(i).name,
                matrix: [...i.matrix.elements],
            })),
        }),
        /** The ids of the definitions whose geometry is kept: those of the document, and those that undo or redo can bring back. */
        kept: () => doc.root.geometry.definitions().sort(),
        faces(definition = 'root') {
            const { q, colors } = part(definition),
                at = (ids) => ids.map((v) => q.position(v));
            return q.faceIds().map((id) => {
                const f = q.face(id);
                return {
                    id,
                    flat: f.flat && !!f.normal, // one without an area has no normal
                    normal: f.normal,
                    outline: at(f.outline),
                    holes: f.holes.map(at),
                    edges: f.edgeIds.map((e) => q.edgeIdOf(e)),
                    color: colors.get(id) ?? null,
                };
            });
        },
        edges(definition = 'root') {
            const { q } = part(definition);
            return q.edgeIds().map((id) => {
                const e = q.edge(id);
                return {
                    id,
                    start: q.position(e.start),
                    middle: q.edgePointAt(id, 0.5),
                    end: q.position(e.end),
                    curve: e.curve,
                    wire: e.wire,
                };
            });
        },

        /** The text that Save and autosave store, or null in the middle of an edit. */
        save: () => app.savedText(),
        /** From now on the view cannot be drawn, and fails with this message. Without one it can again. */
        breakDisplay(text = null) {
            broken = text;
        },
        /** The messages of the errors of the display, which `errors()` of the test hook holds in the page. */
        reported: () => [...reported],
        /** Whether the last drawing showed the whole model. If not, the page says so in its notice bar. */
        shownWhole: () => whole,
        /** The names of the operations of the application, to ask for a test of each. */
        operations: () => Object.keys(ops),
        /** The instance whose group is edited, or null. Undo and redo can change it. */
        edited: () => state.editInst?.id ?? null,
        /** What is selected: faces and edges by their ids, and instances by theirs. */
        selected: () => ({
            faces: [...selection.faces],
            edges: [...selection.edges],
            instances: [...selection.insts].map((i) => i.id),
        }),

        /** Replace the document by a saved one, as one step. */
        async open(text) {
            const { next, refused } = await app.readDoc(text);
            if (refused) return { ok: false, message: refused };
            return result(() => replace('Open', next));
        },
        openSample: () => result(async () => replace('Sample', await app.buildSample())),

        /** What a typed text means: `{ value }`, or `{ refused }` with the message. A length and a pair are in meters. */
        typed: {
            length: (text, units) => typed(() => app.parseLength(text, units)),
            /** A length that is not zero, and below zero only when it is `signed`. */
            size: (text, units, signed = false) => inUnits(units, () => typed(() => app.parseSize(text, signed))),
            pair: (text, units, comma = false) => typed(() => app.parsePair(text, units, comma)),
            number: (text) => typed(() => app.parseNumber(text, 'an angle', '22.5')),
        },
        formatLength: app.formatLength,
        formatArea: (area, units) => inUnits(units, () => app.formatArea(area)),
        formatVolume: (volume, units) => inUnits(units, () => app.formatVolume(volume)),
    };
}
