// A finished opening, and what stands out of a wall: a copy cuts the solid on which it lands, or joins it, and Delete closes the
// wall again (D016-6). Lengths are in feet, and volumes in cubic feet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { box, boxGroup, FT, faceToward, ft, ft3, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

const FRONT = [0, -1, 0],
    RED = '#ff0000',
    GREEN = '#00ff00';
/** @type {(sides: number[], y?: number) => number[][]} */
const upright = ([x0, x1, z0, z1], y = 0) => [ft(x0, y, z0), ft(x1, y, z0), ft(x1, y, z1), ft(x0, y, z1)];
const push = (core, face, by, inside) => ok(core.run('push', { face, distance: by * FT, inside }));
/** Draw an upright rectangle on a wall, and push it in, or pull it out. */
async function cut(core, sides, by, y = 0, inside = undefined) {
    const { faces } = await ok(core.run('rectangle', { corners: upright(sides, y), inside }));
    await push(core, faces[0], by, inside);
}
const at = (x, z) => ft(x, 0, z);
/**
 * What is made on a wall 1' thick, each with the volume that it takes out, and the box around it: x and z from and to.
 * @type {Record<string, { make: (core: any) => Promise<void>, takes: number, sides: number[] }>}
 */
const SHAPES = {
    window: { make: (core) => cut(core, [3, 6, 3, 7], -1), takes: 12, sides: [3, 6, 3, 7] },
    door: { make: (core) => cut(core, [3, 6, 0, 7], -1), takes: 21, sides: [3, 6, 0, 7] },
    recess: { make: (core) => cut(core, [3, 6, 3, 7], -0.5), takes: 6, sides: [3, 6, 3, 7] },
    'round window': {
        async make(core) {
            const face = faceToward(core, FRONT).id,
                circle = { center: at(4.5, 5), radius: FT, normal: FRONT, face };
            await push(core, (await ok(core.run('circle', circle))).faces[0], -1);
        },
        takes: Math.PI,
        sides: [3.5, 5.5, 4, 6],
    },
    'arched door': {
        async make(core) {
            await ok(core.run('line', { points: [at(3, 0), at(3, 6)] }));
            await ok(core.run('arc', { start: at(3, 6), end: at(6, 6), bulge: at(4.5, 7.5) }));
            await ok(core.run('line', { points: [at(6, 6), at(6, 0)] }));
            const arch = core.faces().find((f) => f.normal[1] < -0.9 && f.outline.every((p) => p[0] < 7 * FT));
            await push(core, arch.id, -1);
        },
        takes: 18 + (Math.PI * 1.5 ** 2) / 2,
        sides: [3, 6, 0, 7.5],
    },
    'stepped window': {
        async make(core) {
            await cut(core, [3, 7, 3, 7], -0.3);
            await cut(core, [3.5, 6.5, 3.5, 6.5], -0.7, 0.3);
        },
        takes: 16 * 0.3 + 9 * 0.7,
        sides: [3, 7, 3, 7],
    },
    'window with a slanted side': {
        async make(core) {
            await cut(core, [3, 6, 3, 7], -1);
            const edge = core.edges().find((e) => [6, 1, 5].every((v, i) => Math.abs(e.middle[i] - v * FT) < 1e-6));
            await ok(core.run('transform', { entities: [edge.id], matrix: moveBy(0.5, 0, 0) }));
        },
        takes: 13,
        sides: [3, 6.5, 3, 7],
    },
    'block that stands out': { make: (core) => cut(core, [3, 6, 3, 7], 0.5), takes: -6, sides: [3, 6, 3, 7] },
};
/** A wall of 20' by 1' by 9', or of another size, with one of the shapes. */
async function wallWith(name, size = [20, 1, 9]) {
    const core = await createCore();
    await box(core, 0, 0, ...size);
    await SHAPES[name].make(core);
    return core;
}
/**
 * What a box that is dragged around x and z from and to takes: the faces and the lines that lie in it as a whole.
 * @param {any} core @param {number[]} sides @param {{ y?: number[], definition?: string }} [options]
 */
function dragged(core, [x0, x1, z0, z1], { y = [-1, 1], definition = 'root' } = {}) {
    const [low, high] = [
            [x0, y[0], z0],
            [x1, y[1], z1],
        ].map((p) => ft(...p)),
        isIn = (p) => p.every((v, i) => v > low[i] - 1e-3 && v < high[i] + 1e-3),
        edges = core
            .edges(definition)
            .filter((e) => [e.start, e.middle, e.end].every(isIn))
            .map((e) => e.id),
        faces = core.faces(definition).filter((f) => f.edges.every((id) => edges.includes(id)));
    return [...faces.map((f) => f.id), ...edges];
}
/** A wall without an opening, or any other box. */
async function wall(size = [20, 1, 9]) {
    const core = await createCore();
    await box(core, 0, 0, ...size);
    return core;
}
const selected = (core) => [...core.selected().faces, ...core.selected().edges];
const copy = (core, entities, matrix, options) =>
    core.run('transform', { entities, matrix, copy: true, id: 'copy', ...options });
/**
 * What `5x` does, and `/5`: the places k × `by`, or the shares k / count of it.
 * @param {any} core @param {number} n @param {number[]} by
 * @param {{ divide?: boolean, follows?: string[], id?: string, replaces?: string, inside?: string }} [options]
 */
const count = (core, n, by, { divide = false, ...options } = {}) =>
    core.run('arrayCopies', {
        matrices: Array.from({ length: n }, (_, i) => moveBy(...by.map((v) => (v * (i + 1)) / (divide ? n : 1)))),
        follows: ['copy'],
        ...options,
    });
const erase = (core, entities, options) => core.run('erase', { entities, ...options });
/** The volume of a definition, its solids and its faces. It has no problem and no loose point. */
function shape(core, id = 'root') {
    const d = core.read().definitions.find((one) => one.id === id);
    assert.deepEqual([d.problems, d.loosePoints], [0, 0]);
    return [Number(ft3(d.volume ?? 0).toFixed(2)), d.solids, d.counts.faceCount];
}
/** The same of a model that is one solid and nothing else. */
function solid(core) {
    const [volume, solids] = shape(core);
    assert.deepEqual([solids, core.read().definitions[0].closed], [1, [true]]);
    return volume;
}
const rounded = (volume) => Number(volume.toFixed(2));
/** Run an edit, take it back and make it again: each state has the text that it had. */
async function there(core, run) {
    const before = core.save();
    await ok(run());
    const after = core.save();
    await ok(core.undo());
    assert.equal(core.save(), before);
    await ok(core.redo());
    assert.equal(core.save(), after);
}

for (const [name, { takes, sides }] of Object.entries(SHAPES))
    test(`a copied ${name} changes the wall like the first, and Delete leaves no trace of either`, async () => {
        const core = await wallWith(name),
            first = dragged(core, sides),
            faces = core.faces().filter((f) => first.includes(f.id)).length,
            lines = first.length - faces;
        assert.equal(solid(core), rounded(180 - takes));
        await there(core, () => copy(core, first, moveBy(8, 0, 0)));
        assert.equal(solid(core), rounded(180 - 2 * takes));
        assert.deepEqual([core.selected().faces.length, core.selected().edges.length], [faces, lines]);
        await there(core, () => erase(core, selected(core)));
        assert.equal(solid(core), rounded(180 - takes));
        await there(core, () => erase(core, dragged(core, sides)));
        assert.equal(solid(core), 180);
        assert.deepEqual(core.read().definitions[0].counts, { vertexCount: 8, edgeCount: 12, faceCount: 6 });
    });

test('a copy cuts as deep as the first, into a thicker wall and through a thinner one', async () => {
    for (const [name, thickness, takes, sides] of /** @type {[string, number, number, number][]} */ ([
        ['window', 2, 12, 5], // on a thicker wall it has a back
        ['window', 0.5, 6, 4],
        ['recess', 2, 6, 5],
        ['recess', 0.5, 6, 4],
        ['round window', 2, Math.PI, 2],
        ['block that stands out', 0.5, -6, 5],
    ])) {
        const core = await wallWith(name),
            [before] = shape(core),
            first = dragged(core, SHAPES[name].sides);
        await box(core, 0, 10, 20, 10 + thickness, 9);
        await there(core, () => copy(core, first, moveBy(0, 10, 0)));
        assert.deepEqual(
            shape(core).slice(0, 2),
            [rounded(before + 180 * thickness - takes), 2],
            `${name}, ${thickness}'`,
        );
        assert.equal(core.selected().faces.length, sides);
        await there(core, () => erase(core, selected(core)));
        assert.deepEqual(shape(core).slice(0, 2), [rounded(before + 180 * thickness), 2]);
    }
});

test('a copy that reaches over the end of a wall changes what is there of it', async () => {
    for (const [name, half] of /** @type {[string, number][]} */ ([
        ['window', 6],
        ['round window', Math.PI / 2],
        ['block that stands out', -6], // all of it stands out, and hangs on the wall with one half
    ])) {
        const core = await wallWith(name),
            { takes, sides } = SHAPES[name];
        await there(core, () => copy(core, dragged(core, sides), moveBy(15.5, 0, 0)));
        assert.equal(solid(core), rounded(180 - takes - half), name);
        await there(core, () => erase(core, selected(core)));
        assert.equal(solid(core), rounded(180 - takes), name);
    }
});

test('a window turned around the corner of a house cuts the wall on the other side', async () => {
    const core = await wallWith('window');
    await box(core, -1, 0, 0, 20, 9);
    assert.equal(solid(core), 180 - 12 + 180);
    await there(core, () =>
        copy(core, dragged(core, SHAPES.window.sides), [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    );
    assert.equal(solid(core), 180 - 24 + 180);
    const [face] = core.faces().filter((f) => core.selected().faces.includes(f.id));
    assert.ok(face.outline.every(([x, y]) => x > -1.01 * FT && x < 0.01 && y > 2.99 * FT && y < 6.01 * FT));
});

test('a copy over another opening makes it larger, and one exactly on itself changes nothing', async () => {
    const core = await wallWith('window'),
        first = dragged(core, SHAPES.window.sides);
    await there(core, () => copy(core, first, moveBy(1.5, 0, 1)));
    assert.equal(solid(core), 180 - 24 + 1.5 * 3);
    await ok(core.undo());
    const before = core.save();
    const same = await copy(core, first, moveBy(0, 0, 0));
    assert.deepEqual([same.ok, same.message], [true, 'That copy is there already, so nothing changed.']);
    assert.equal(core.save(), before);
});

test('5x and /5 repeat a window along a wall, and another count takes their place', async () => {
    const core = await wallWith('window', [40, 1, 9]),
        first = dragged(core, SHAPES.window.sides);
    await ok(copy(core, first, moveBy(6, 0, 0)));
    const one = core.save();
    await ok(count(core, 5, [6, 0, 0]));
    assert.equal(solid(core), 360 - 6 * 12);
    assert.deepEqual([core.selected().faces.length, core.selected().edges.length], [20, 60]);
    await ok(core.undo());
    assert.equal(core.save(), one);

    await ok(copy(core, first, moveBy(30, 0, 0), { id: 'far' }));
    await there(core, () => count(core, 5, [30, 0, 0], { divide: true, follows: ['far'] }));
    assert.equal(solid(core), 360 - 6 * 12);
});

test('3x after 5x takes its place', async () => {
    const core = await wallWith('window', [40, 1, 9]);
    await ok(copy(core, dragged(core, SHAPES.window.sides), moveBy(6, 0, 0)));
    await ok(count(core, 5, [6, 0, 0], { id: 'five' }));
    await ok(count(core, 3, [6, 0, 0], { follows: ['copy', 'five'] }));
    assert.equal(solid(core), 360 - 4 * 12);
    assert.equal(core.selected().faces.length, 12);
});

test('copies that overlap take a step each, and a count with too many of them is refused', async () => {
    const core = await wallWith('window', [40, 1, 9]);
    await ok(copy(core, dragged(core, SHAPES.window.sides), moveBy(0.01, 0, 0)));
    const before = core.save(),
        refused = await count(core, 400, [0.01, 0, 0]);
    assert.equal(refused.ok, false);
    const [, fit] = refused.message.match(/(\d+) copies fit here: type a smaller count\.$/);
    assert.equal(core.save(), before);
    await ok(count(core, Number(fit), [0.01, 0, 0]));
    assert.equal(solid(core), rounded(360 - 12 - 0.04 * fit));
});

test('several openings are copied at once, and deleted at once', async () => {
    const core = await wallWith('window', [60, 1, 9]);
    await ok(copy(core, dragged(core, SHAPES.window.sides), moveBy(6, 0, 0)));
    await ok(count(core, 2, [6, 0, 0]));
    await there(core, () => copy(core, dragged(core, [3, 18, 3, 7]), moveBy(20, 0, 0)));
    assert.equal(solid(core), 540 - 6 * 12);
    assert.equal(core.selected().faces.length, 12);
    await there(core, () => erase(core, dragged(core, [3, 38, 3, 7])));
    assert.equal(solid(core), 540);
});

test('a window is copied with the solid that stands in it, a group and a loose line', async () => {
    const core = await createCore(),
        instance = await boxGroup(core, 4, -3, 5, -2, 1);
    await box(core, 0, 0, 40, 1, 9);
    await SHAPES.window.make(core);
    await cut(core, [4, 5, 4, 6], 0.5, 0.2); // a solid of its own, which touches nothing
    const pane = core
        .faces()
        .filter((f) =>
            f.outline.every((p) => p[1] > 0.19 * FT && p[1] < 0.71 * FT && p[0] > 3.5 * FT && p[0] < 5.5 * FT),
        );
    assert.equal(pane.length, 6);
    await ok(core.run('line', { points: [ft(4, -0.5, 4), ft(5, -0.5, 5)] }));
    const before = shape(core);
    assert.deepEqual(before.slice(0, 2), [360 - 12 + 1, 2]);
    const all = dragged(core, SHAPES.window.sides);
    await ok(copy(core, all, moveBy(8, 0, 0), { instances: [instance] }));
    assert.deepEqual(shape(core).slice(0, 2), [360 - 24 + 2, 3]);
    await ok(count(core, 3, [8, 0, 0]));
    assert.deepEqual(shape(core).slice(0, 2), [360 - 48 + 4, 5]);
    assert.equal(core.read().instances.length, 4);
    assert.equal(core.edges().filter((e) => e.wire).length, 4);
    await there(core, () => erase(core, all));
    assert.deepEqual(shape(core).slice(0, 2), [360 - 36 + 3, 4]);
    assert.equal(core.edges().filter((e) => e.wire).length, 3);
});

test('a window is copied inside a group, and in a stretched one by the distance that is seen', async () => {
    const core = await createCore(),
        inside = await boxGroup(core, 0, 0, 40, 1, 9),
        [{ definition }] = core.read().instances;
    await cut(core, [3, 6, 3, 7], -1, 0, inside);
    const first = dragged(core, SHAPES.window.sides, { definition });
    await there(core, () => copy(core, first, moveBy(8, 0, 0), { inside }));
    assert.deepEqual(shape(core, definition).slice(0, 2), [360 - 24, 1]);
    await there(core, () => erase(core, selected(core), { inside }));
    assert.deepEqual(shape(core, definition).slice(0, 2), [360 - 12, 1]);

    await ok(core.run('transform', { instances: [inside], matrix: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }));
    await there(core, () => copy(core, first, moveBy(8, 0, 0), { inside }));
    assert.deepEqual(shape(core, definition).slice(0, 2), [360 - 24, 1]);
    const starts = core.faces(definition).filter((f) => core.selected().faces.includes(f.id));
    assert.equal(rounded(Math.min(...starts.flatMap((f) => f.outline.map((p) => p[0]))) / FT), 7); // 4' in the group are 8' seen
});

test('a door is copied along a wall with a floor inside, and the floor keeps its lines', async () => {
    for (const thickness of [1, 0.5]) {
        const core = await createCore(),
            inner = 20 - thickness;
        await box(core, 0, 0, 20, 20, 9);
        await ok(core.run('inset', { face: faceToward(core, [0, 0, 1]).id, distance: thickness * FT }));
        const room = core
            .faces()
            .find((f) => f.normal[2] > 0.9 && f.outline.every((p) => p[0] > 0.4 * FT && p[0] < 19.6 * FT));
        await push(core, room.id, -9);
        await ok(core.run('rectangle', { corners: level(thickness, thickness, inner, inner) }));
        for (const points of [
            [ft(2, 2, 0), ft(18, 2.3, 0)],
            [ft(13, thickness, 0), ft(13, 8, 0)],
        ])
            await ok(core.run('line', { points }));
        const lines = () =>
                core
                    .edges()
                    .filter((e) => e.wire)
                    .map((e) =>
                        [e.start, e.end]
                            .flat()
                            .map((v) => rounded(v / FT))
                            .join(),
                    )
                    .sort(),
            floor = () =>
                core.faces().filter((f) => f.normal[2] > 0.9 && f.outline.every((p) => Math.abs(p[2]) < 1e-6)).length,
            [walls] = shape(core),
            before = lines();
        assert.deepEqual([before.length, floor()], [4, 1]);
        await cut(core, [3, 6, 0, 7], -thickness);
        const first = dragged(core, SHAPES.door.sides, { y: [-0.1, thickness + 0.1] });
        await there(core, () => copy(core, first, moveBy(8, 0, 0)));
        assert.deepEqual(shape(core).slice(0, 2), [walls - 42 * thickness, 1]);
        assert.deepEqual([lines(), floor()], [before, 1]);
        await there(core, () => erase(core, selected(core)));
        assert.deepEqual(shape(core).slice(0, 2), [walls - 21 * thickness, 1]);
        assert.deepEqual([lines(), floor()], [before, 1]);
    }
});

test('a deep door that is copied onto a thin wall leaves the floor behind it whole', async () => {
    const core = await wallWith('door');
    await box(core, 0, 10, 20, 10.5, 9);
    await ok(core.run('rectangle', { corners: level(0, 10.5, 20, 20) }));
    const first = dragged(core, SHAPES.door.sides);
    await there(core, () => copy(core, first, moveBy(8, 10, 0)));
    assert.deepEqual(shape(core).slice(0, 2), [159 + 90 - 10.5, 2]);
    const floor = core.faces().filter((f) => f.outline.every((p) => p[1] > 10.4 * FT && Math.abs(p[2]) < 1e-6));
    assert.deepEqual([floor.length, floor[0].holes], [1, []]);
    assert.equal(core.edges().filter((e) => e.middle[1] > 10.6 * FT && Math.abs(e.middle[2]) < 1e-6).length, 3); // its free sides
});

test('a copy in the air stays open and loose, also beyond the end of the wall', async () => {
    const core = await wallWith('window'),
        first = dragged(core, SHAPES.window.sides);
    await there(core, () => copy(core, first, moveBy(0, 0, 20)));
    assert.deepEqual(
        [shape(core), core.read().definitions[0].closed],
        [
            [168, 1, 14],
            [true, false],
        ],
    );
    await ok(core.undo());
    await ok(copy(core, first, moveBy(6, 0, 0)));
    await ok(count(core, 4, [6, 0, 0]));
    assert.deepEqual(
        [shape(core), core.read().definitions[0].closed],
        [
            [180 - 36, 1, 26],
            [true, false, false],
        ],
    );
});

test('a copied opening keeps its paint, and the wall keeps its own when one is deleted', async () => {
    for (const name of ['window', 'round window', 'arched door', 'block that stands out']) {
        const core = await wallWith(name),
            first = dragged(core, SHAPES[name].sides),
            wall = core.faces().find((f) => f.normal?.[2] > 0.9 && f.outline.every((p) => p[2] > 8.9 * FT)).id,
            front = core.faces().filter((f) => f.normal?.[1] < -0.9 && !first.includes(f.id)),
            [inner] = first,
            painted = (color) =>
                core
                    .faces()
                    .filter((f) => f.color === color)
                    .map((f) => f.id);
        assert.equal(front.length, 1);
        await ok(core.run('paint', { faces: [front[0].id, wall], color: RED }));
        await ok(core.run('paint', { faces: [inner], color: GREEN }));
        await there(core, () => copy(core, first, moveBy(8, 0, 0)));
        assert.equal(painted(GREEN).length, 2);
        assert.equal(painted(GREEN).filter((id) => core.selected().faces.includes(id)).length, 1);
        assert.equal(painted(RED).length, 2);
        await there(core, () => erase(core, selected(core)));
        await there(core, () => erase(core, first));
        assert.deepEqual([painted(GREEN), painted(RED).sort()], [[], [front[0].id, wall].sort()]);
        assert.equal(solid(core), 180);
    }
});

test('faces without their lines, or with one line missing, are deleted as they are and leave a hole', async () => {
    for (const pick of [(ids, faces) => ids.filter((id) => faces.includes(id)), (ids) => ids.slice(0, -1)]) {
        const core = await wallWith('window'),
            first = dragged(core, SHAPES.window.sides);
        await ok(
            erase(
                core,
                pick(
                    first,
                    core.faces().map((f) => f.id),
                ),
            ),
        );
        assert.equal(core.read().definitions[0].solids, 0);
    }
});

test('a tower is cut off by its lines alone, and the slab under it is whole', async () => {
    const core = await createCore();
    await box(core, 0, 0, 20, 20, 1);
    const { faces } = await ok(core.run('rectangle', { corners: level(5, 5, 8, 8, 1) }));
    await push(core, faces[0], 4);
    const first = dragged(core, [5, 8, 1, 5], { y: [5, 8] });
    await there(core, () => copy(core, first, moveBy(8, 0, 0)));
    assert.equal(solid(core), 400 + 2 * 36);
    const lines = first.filter((id) => core.edges().some((e) => e.id === id));
    await there(core, () => erase(core, lines));
    assert.equal(solid(core), 400 + 36);
});

test('an opening and something else are deleted together', async () => {
    const core = await wallWith('window');
    await box(core, 0, 5, 2, 7, 2);
    const other = core.faces().filter((f) => f.outline.every((p) => p[1] > 4 * FT));
    await there(core, () =>
        erase(core, [...dragged(core, SHAPES.window.sides), ...other.flatMap((f) => [f.id, ...f.edges])]),
    );
    assert.equal(solid(core), 180);
});

test('lines that lie loose in the model, or hang on a wall, stay when a window is copied and deleted', async () => {
    const core = await wallWith('window');
    await ok(core.run('line', { points: [ft(4, -5, 4), ft(5, -5, 5)] }));
    await ok(core.run('arc', { start: ft(4, -8, 4), end: ft(5, -8, 4), bulge: ft(4.5, -8, 4.5) }));
    await ok(core.run('line', { points: [ft(15, 0, 9), ft(15, -3, 9), ft(16, -3, 9)] }));
    const wires = () =>
        core
            .edges()
            .filter((e) => e.wire)
            .map((e) => e.middle.map((v) => rounded(v / FT)).join())
            .sort();
    const before = wires();
    assert.equal(before.length, 4);
    await there(core, () => copy(core, dragged(core, SHAPES.window.sides), moveBy(8, 0, 0)));
    assert.deepEqual([shape(core)[0], wires()], [180 - 24, before]);
    await there(core, () => erase(core, selected(core)));
    assert.deepEqual([shape(core)[0], wires()], [180 - 12, before]);
});

test('a deleted window leaves the lines that were drawn beside it on the wall, as a drawn one does', async () => {
    for (const draw of [
        (core) => core.run('rectangle', { corners: upright([6, 8, 3, 7]) }), // it shares a side with the window
        (core) => core.run('line', { points: [at(0, 3), at(3, 3)] }),
    ]) {
        const core = await wallWith('window');
        await ok(draw(core));
        const first = dragged(core, SHAPES.window.sides),
            others = () =>
                core
                    .edges()
                    .filter((e) => !first.includes(e.id))
                    .map((e) => e.middle.map((v) => rounded(v / FT)).join())
                    .sort(),
            before = others();
        await there(core, () => erase(core, first));
        assert.deepEqual([shape(core).slice(0, 2), others()], [[180, 1], before]);
    }
});

test('a window is copied with the sill that touches it, and a door with its canopy or its step, and Delete takes both', async () => {
    for (const [name, opening, piece, out, takes] of /** @type {[string, number[], number[], number, number][]} */ ([
        ['a wider sill', [3, 6, 3, 7], [2.5, 6.5, 2.7, 3], 0.3, 12 - 0.36],
        ['a sill as wide as the window', [3, 6, 3, 7], [3, 6, 2.7, 3], 0.3, 12 - 0.27],
        ['a canopy', [3, 6, 0, 7], [2.5, 6.5, 7, 7.3], 2, 21 - 2.4],
        ['a step', [3, 6, 1, 7], [2.5, 6.5, 0, 1], 2, 18 - 8],
    ])) {
        const core = await wall([40, 1, 9]);
        await cut(core, opening, -1);
        await cut(core, piece, out);
        const before = solid(core),
            first = dragged(core, [2.5, 6.5, 0, 7.5], { y: [-2, 1] }),
            inFront = (from) =>
                core
                    .faces()
                    .filter((f) => f.outline.some((p) => p[1] < -0.01 && p[0] > from * FT && p[0] < (from + 5) * FT))
                    .length;
        assert.equal(before, rounded(360 - takes), name);
        await there(core, () => copy(core, first, moveBy(8, 0, 0)));
        assert.equal(solid(core), rounded(360 - 2 * takes), name);
        assert.equal(inFront(10), inFront(2), name);
        await ok(core.undo());
        await ok(copy(core, first, moveBy(8, 0, 0)));
        await ok(count(core, 3, [8, 0, 0]));
        assert.equal(solid(core), rounded(360 - 4 * takes), name);
        await there(core, () => erase(core, selected(core)));
        assert.equal(solid(core), before, name);
        await there(core, () => erase(core, first));
        assert.deepEqual([solid(core), core.faces().length], [360, 6], name);
    }
});

test('a copied window cuts wherever it ends at the top of a wall or at its bottom, and a recess goes through a thin wall', async () => {
    for (const [name, matrices] of /** @type {[string, number[][]][]} */ ([
        ['window', [4, 8, 9, 10, 14].flatMap((x) => [moveBy(x, 0, 2), moveBy(x, 0, -3)])],
        ['recess', [0, 4, 8, 9, 10, 14].map((x) => moveBy(x, 10, 0))],
    ]))
        for (const matrix of matrices) {
            const core = await wallWith(name);
            if (name === 'recess') await box(core, 0, 10, 20, 10.5, 9);
            const [before] = shape(core),
                copied = await ok(copy(core, dragged(core, SHAPES[name].sides), matrix));
            assert.equal(copied.message, undefined);
            assert.equal(shape(core)[0], before - SHAPES[name].takes, `${name}, ${matrix.slice(12)}`);
        }
});

test('a copy beside an opening, or over a part of it, has the whole of it selected, and Delete closes that', async () => {
    for (const [by, volume] of /** @type {[number[], number][]} */ ([
        [[3, 0, 0], 156], // its own width
        [[1.5, 0, 0], 162],
        [[1.5, 0, 1], 160.5],
        [[0, 0, 2], 162], // up to the top of the wall
        [[0, 0, -3], 159], // down to the ground
        [[0, 0, -4], 159],
    ])) {
        const core = await wallWith('window');
        await there(core, () => copy(core, dragged(core, SHAPES.window.sides), moveBy(...by)));
        assert.equal(solid(core), volume);
        await there(core, () => erase(core, selected(core)));
        assert.deepEqual([solid(core), core.faces().length], [180, 6], `by ${by}`);
    }
    const row = await wallWith('window'),
        first = dragged(row, SHAPES.window.sides);
    await ok(copy(row, first, moveBy(6, 0, 0)));
    await ok(copy(row, first, moveBy(3, 0, 0))); // into the gap between two
    assert.equal(solid(row), 180 - 36);
    await ok(erase(row, selected(row)));
    assert.deepEqual([solid(row), row.faces().length], [180, 6]);
    await ok(row.undo());
    await ok(copy(row, selected(row), moveBy(9, 0, 0)));
    assert.equal(solid(row), 180 - 2 * 36 + 4, 'the row is copied as a whole, and the wall ends before it does');
});

test('some walls of a plain box are copied as the open shapes that they are, and fill nothing', async () => {
    const isWall = (f) => Math.abs(f.normal?.[2] ?? 0) < 0.1;
    for (const [pick, up] of /** @type {[(f: any) => boolean, number[]][]} */ ([
        [isWall, [0, 0, 9]], // a second story
        [(f) => isWall(f) && f.normal[0] > -0.9, [0, 0, 9]],
        [(f) => isWall(f) && f.normal[0] > -0.9, [3, 0, 0]],
        [(f) => f.normal[2] > -0.9, [40, 5, 1]], // a box without its bottom, onto a slab
    ])) {
        const core = await wall([20, 10, 9]);
        await box(core, 30, 0, 70, 20, 1);
        const [before] = shape(core),
            walls = core.faces().filter((f) => pick(f) && f.outline.every((p) => p[0] < 21 * FT)),
            ids = [...walls.map((f) => f.id), ...new Set(walls.flatMap((f) => f.edges))];
        await there(core, () => copy(core, ids, moveBy(...up)));
        assert.equal(shape(core)[0], before);
        assert.equal(core.selected().faces.length >= walls.length, true, `${walls.length} walls by ${up}`);
    }
    const column = await createCore(),
        circle = { center: ft(0, 0, 0), radius: FT, normal: UP };
    await push(column, (await ok(column.run('circle', circle))).faces[0], 9);
    const side = column.faces().filter((f) => !f.flat);
    await ok(copy(column, [side[0].id], moveBy(0, 0, 9)));
    assert.equal(shape(column)[0], rounded(9 * Math.PI));
});

test('a copy that only touches a wall, or lies in an opening that is larger, stays loose', async () => {
    const core = await wallWith('window');
    await cut(core, [10, 18, 1, 8], -1);
    const [before] = shape(core);
    for (const by of [
        [17, 0, 0], // on the end of the wall
        [9, 0, 0],
        [7, 0, 0], // at the side of the larger one
    ]) {
        await ok(copy(core, dragged(core, SHAPES.window.sides), moveBy(...by)));
        assert.equal(shape(core)[0], before);
        assert.equal(core.read().definitions[0].closed.includes(false), true, `by ${by}`);
        await ok(core.undo());
    }
});

// Limitation: some-openings-stay-bare-faces
test('openings of some kinds are copied and deleted as bare faces', async () => {
    const atTheEnd = await createCore();
    await box(atTheEnd, 0, 0, 20, 1, 9);
    await cut(atTheEnd, [17, 20, 0, 7], -1);
    const stepped = await createCore();
    await box(stepped, 0, 0, 20, 1, 9);
    for (const [y, radius, by] of [
        [0, 1.5, -0.3],
        [0.3, 1, -0.7],
    ]) {
        const wall = stepped
            .faces()
            .filter((f) => f.normal?.[1] < -0.9 && Math.abs(f.outline[0][1] - y * FT) < 1e-6)
            .at(-1).id;
        const circle = { center: ft(4.5, y, 5), radius: radius * FT, normal: FRONT, face: wall };
        await push(stepped, (await ok(stepped.run('circle', circle))).faces[0], by);
    }
    const tower = await createCore();
    await push(
        tower,
        (await ok(tower.run('circle', { center: ft(0, 0, 0), radius: 10 * FT, normal: UP }))).faces[0],
        9,
    );
    const body = await ok(tower.run('makeGroup', { faces: tower.faces().map((f) => f.id) })),
        cutter = await boxGroup(tower, -2, -12, 2, -6, 6);
    await ok(tower.run('boolean', { kind: 'subtract', instance: body.instance, other: cutter }));
    await ok(tower.run('explode', { instance: tower.read().instances[0].id }));
    // something stands in the recess and comes out of the wall
    const filled = await wall();
    await cut(filled, [3, 7, 3, 7], -0.5);
    await cut(filled, [4, 6, 4, 6], 1.5, 0.5);
    /** @type {[any, number[], number[], number[]?][]} */
    const cases = [
        [filled, [3, 7, 3, 7], moveBy(8, 0, 0)],
        [atTheEnd, [17, 20, 0, 7], moveBy(-10, 0, 0)],
        [stepped, [3, 6, 3.5, 6.5], moveBy(8, 0, 0)],
        [tower, [-2, 2, 0, 6], [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [-11, -5]],
    ];
    for (const [core, sides, matrix, y] of cases) {
        const [before, solids] = shape(core),
            first = dragged(core, sides, { y });
        assert.equal(solids, 1);
        await there(core, () => copy(core, first, matrix));
        assert.equal(shape(core)[0], before, 'the copy cuts nothing');
        await ok(core.undo());
        await there(core, () => erase(core, first));
        assert.equal(core.read().definitions[0].solids, 0, 'the wall is open');
    }
    // two windows that meet only at a corner: a copy is right, and one of them deleted alone leaves a hole
    const corner = await wall();
    await cut(corner, [3, 6, 3, 5], -1);
    await cut(corner, [6, 9, 5, 7], -1);
    const [one, both] = [
        [3, 6, 3, 5],
        [3, 9, 3, 7],
    ].map((sides) => dragged(corner, sides));
    await there(corner, () => copy(corner, one, moveBy(9, 0, 0)));
    assert.equal(solid(corner), 180 - 3 * 6);
    await ok(corner.undo());
    await there(corner, () => erase(corner, one));
    assert.equal(corner.read().definitions[0].solids, 0);
    await ok(corner.undo());
    await there(corner, () => erase(corner, both));
    assert.equal(solid(corner), 180);
});
