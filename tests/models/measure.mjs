// What a record of the model library says of a model, and when it got worse (D005).
import * as K from '@commonplace-technologies/kernel';
import { read } from '../../src/core/formats/read.js';
import { ok } from '../core/helpers.mjs';
import { createCore } from '../core/seam.mjs';
import { described, options } from '../fixtures/describe.mjs';

/** Two numbers of cubic meters are the same up to this share: the last digits depend on the order of a sum, by up to 3e-10 far from the origin. */
export const VOLUME = 1e-9;
/** And two coordinates up to this many meters, a tenth of the distance at which the kernel takes two points for one. */
export const PLACE = 1e-7;

/** @typedef {{ of: string, color: string, faces: number, area: number, middle: number[] }} Paint What a part has of one color, in its own coordinates */
/**
 * @typedef {object} Facts What a record holds. Lengths are meters.
 * @property {number} problems What the kernel's `validate` names
 * @property {number} undrawn Faces and edges that have nothing to draw
 * @property {number} open Shapes that are not closed: loose faces and lines too
 * @property {number} solids
 * @property {number} groups
 * @property {number} copies How often a group is placed
 * @property {number} faces
 * @property {number} edges
 * @property {number} corners
 * @property {number} volume Of all that is placed
 * @property {number[][]} bounds The corners of a box around the box of each part
 * @property {(string | number)[][]} places For all that is placed: its name, and the box around it, both corners in one list
 * @property {Paint[]} paint
 */

/** How many times larger a matrix makes a volume. */
const scaleOf = ([a, b, c, , d, e, f, , g, h, i]) =>
    Math.abs(a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e));
const moved = (m, /** @type {number[]} */ [x, y, z]) =>
    [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]);
const cornersOf = ({ min, max }) =>
    [min, max].flatMap(([x]) => [min, max].flatMap(([, y]) => [min, max].map(([, , z]) => [x, y, z])));
const sum = (list, number) => list.reduce((total, x) => total + number(x), 0);

/** The corners of the smallest box around some points. */
const boxAround = (points) => [Math.min, Math.max].map((end) => [0, 1, 2].map((k) => end(...points.map((p) => p[k]))));

/** What is painted in a part. The middle of a color tells which faces have it, where their number and area would not. */
function paintOf({ name, part: { model, colors } }) {
    const q = K.query(model),
        by = new Map();
    for (const face of q.faceIds())
        if (colors.has(face)) by.set(colors.get(face), [...(by.get(colors.get(face)) ?? []), face]);
    return [...by].map(([color, faceIds]) => {
        const { area, areaCentroid } = q.massProperties({ faceIds });
        return { of: name, color, faces: faceIds.length, area, middle: [...(areaCentroid ?? [])] };
    });
}

/** How many faces and edges the view gets nothing to draw for. */
function undrawn(model) {
    const { faces, edges } = K.tessellate(model).frame({ curvature: false, faceDebug: false }),
        { faceCount, edgeCount } = K.query(model).counts();
    return (
        faceCount
        - faces.filter((f) => f.triangleVertexCount).length
        + edgeCount
        - edges.filter((e) => e.points.length > 3).length
    );
}

/**
 * Opens a saved document in the application, saves it there, and measures what the strict reader finds in that save.
 * @param {string} text
 * @param {{ source?: string }} [core] The text of another app.js
 * @returns {Promise<Facts>}
 */
export async function measure(text, core) {
    await K.loadKernel(); // before that, the kernel knows no volume
    const app = await createCore(core);
    await ok(app.open(text));
    const r = await read(app.save(), options);
    if (!r.ok) throw new Error(`What was saved cannot be opened: ${JSON.stringify(r.error)}`);
    const { root, defs, insts } = r.value.document,
        parts = [root, ...defs].map((part) => ({ ...described(part), part, bounds: K.query(part.model).bounds() })),
        identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const placed = [{ defId: 'root', matrix: identity }, ...insts].map(({ defId, matrix }) => ({
        ...parts.find((p) => p.id === defId),
        matrix,
    }));
    const unknown = parts.find((p) => p.solids && p.volume === null);
    if (unknown) throw new Error(`The kernel gives no volume for the solids of ${unknown.name}`);
    const boxes = placed.flatMap(({ name, bounds, matrix }) =>
        bounds ? [{ name, box: boxAround(cornersOf(bounds).map((p) => moved(matrix, p))) }] : [],
    );
    return {
        problems: sum(parts, ({ part }) => K.validate(part.model).problems.length),
        undrawn: sum(parts, ({ part }) => undrawn(part.model)),
        open: sum(parts, (p) => p.open),
        solids: sum(parts, (p) => p.solids),
        groups: defs.length,
        copies: insts.length,
        faces: sum(parts, (p) => p.faces),
        edges: sum(parts, (p) => p.edges),
        corners: sum(parts, (p) => p.vertices),
        volume: sum(placed, (p) => (p.volume ?? 0) * scaleOf(p.matrix)),
        bounds: boxAround(boxes.flatMap(({ box }) => box)),
        places: boxes.map(({ name, box }) => [name, ...box.flat()]),
        paint: parts.flatMap(paintOf),
    };
}

/** @typedef {{ what: string, was: unknown, is: unknown, better?: boolean }} Difference */
/** Whether two lists of numbers are the same, up to PLACE. One that is not a number is never the same. */
const near = (/** @type {any[]} */ a, /** @type {any[]} */ b) =>
    a.length === b.length && a.every((x, i) => x === b[i] || Math.abs(x - b[i]) <= PLACE);
const nearly = (a, b) => Math.abs(a - b) <= VOLUME * a;

/** What a list holds that the other has not, in words. The order of the two does not count. */
function without(list, other, same) {
    const left = [...other],
        alone = list.filter((x) => {
            const at = left.findIndex((y) => same(x, y));
            if (at >= 0) left.splice(at, 1);
            return at < 0;
        });
    const more = alone.length > 2 ? ` and ${alone.length - 2} more` : '';
    return (
        alone
            .slice(0, 2)
            .map((x) => JSON.stringify(x))
            .join(' ') + more || 'nothing else'
    );
}

/** How many open shapes became solids. Where one is only gone, or a solid is, that is none. */
const closed = (record, found) =>
    found.solids > record.solids && found.solids - record.solids === record.open - found.open
        ? record.open - found.open
        : 0;

/** What holds for each number of a record: each rule answers with the differences that count. */
const RULES = {
    /** May only become fewer. */
    *defects(record, found) {
        for (const [key, what] of [
            ['problems', 'problems that the kernel names'],
            ['undrawn', 'faces and edges that are not drawn'],
        ])
            yield { what, was: record[key], is: found[key], better: found[key] < record[key] };
    },
    /** An open shape may become a solid. Otherwise there are as many solids and as many open shapes as before. */
    *shapes(record, found) {
        const shapes = (f) => `${f.solids} closed and ${f.open} open`;
        yield { what: 'shapes', was: shapes(record), is: shapes(found), better: closed(record, found) > 0 };
    },
    /** Stay as they are: a copy may not stand elsewhere, and a color may not go to another face. */
    *places(record, found) {
        for (const key of ['groups', 'copies']) yield { what: key, was: record[key], is: found[key] };
        const samePaint = (/** @type {Paint} */ a, /** @type {Paint} */ b) =>
            near([a.of, a.color, a.faces, ...a.middle], [b.of, b.color, b.faces, ...b.middle])
            && nearly(a.area, b.area);
        for (const [key, what, same] of /** @type {const} */ ([
            ['places', 'places in m', near],
            ['paint', 'paint', samePaint],
        ]))
            yield {
                what,
                was: without(record[key], found[key], same),
                is: without(found[key], record[key], same),
            };
    },
    /** Stay as they are, up to VOLUME and PLACE. Where an open shape became a solid, the volume may grow. */
    *size(record, found) {
        const more = found.volume - record.volume,
            grew = more > 0 && closed(record, found) > 0;
        if (!nearly(record.volume, found.volume) && !grew)
            yield { what: 'volume in m³', was: record.volume, is: found.volume };
        if (!near(record.bounds.flat(), found.bounds.flat()))
            yield { what: 'bounds in m', was: JSON.stringify(record.bounds), is: JSON.stringify(found.bounds) };
    },
};

/**
 * Compares a model with its record, which may improve and never regress, by the rules above. The numbers of faces, edges
 * and corners may change together with an improvement. Alone, nobody can tell whether that is good, so a person looks at it.
 * @param {Facts} record
 * @param {Facts} found
 * @returns {{ worse: string[], better: string[] }} Each difference in words, or nothing when the model is as recorded
 */
export function compare(record, found) {
    const say = (/** @type {Difference} */ { what, was, is }) => `${what}: ${was} in the record, now ${is}`,
        differ = (/** @type {Difference} */ d) => d.was !== d.is;
    const all = Object.values(RULES).flatMap((rule) =>
            /** @type {Difference[]} */ ([...rule(record, found)]).filter(differ),
        ),
        worse = all.filter((d) => !d.better).map(say),
        better = all.filter((d) => d.better).map(say);
    const counts = ['faces', 'edges', 'corners'].map((key) => ({ what: key, was: record[key], is: found[key] }));
    (worse.length || !better.length ? worse : better).push(...counts.filter(differ).map(say));
    return { worse, better };
}
