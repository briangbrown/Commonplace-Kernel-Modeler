// How each model of the library is drawn: the edits of a user, on a new and empty document (D005).
// The numbers are feet, as in tests/core/helpers.mjs.
import { box, boxGroup, FT, faceToward, ft, level, moveBy, ok, UP } from '../core/helpers.mjs';

const FRONT = [0, -1, 0];
const TILE = '#a8482e',
    WOOD = '#c9a27a',
    BLUE = '#336699';

/** Draws a rectangle on a wall that faces the front, and pushes it in. */
async function opening(core, x0, z0, x1, z1, { y = 0, depth = 0.5 } = {}) {
    const corners = [ft(x0, y, z0), ft(x1, y, z0), ft(x1, y, z1), ft(x0, y, z1)];
    const [face] = (await ok(core.run('rectangle', { corners }))).faces;
    await ok(core.run('push', { face, distance: -depth * FT }));
}
/** Walls half a foot thick around a floor of 20' by 14'. `divide` draws on the floor before the walls go up. */
async function walls(core, divide = async () => {}) {
    const [floor] = (await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }))).faces;
    await ok(core.run('inset', { face: floor, distance: 0.5 * FT }));
    await divide();
    return core.faces().find((f) => f.holes.length).id;
}
/** A building of 20' by 14' by 8' whose ridge, along its length, is 5' higher. */
async function gable(core) {
    await box(core, 0, 0, 20, 14, 8);
    const ridge = (await ok(core.run('line', { points: [ft(0, 7, 8), ft(20, 7, 8)] }))).edges;
    await ok(core.run('transform', { entities: ridge, matrix: moveBy(0, 0, 5) }));
}
/** Everything that is loose, as a group. */
const group = async (core) =>
    (await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id), edges: core.edges().map((e) => e.id) })))
        .instance;
const copy = async (core, instance, matrix) =>
    (await ok(core.run('transform', { instances: [instance], matrix, copy: true }))).instances[0];

/** What a model holds, and the edits that draw it. */
export const models = {
    'walls-with-openings': {
        holds: 'Walls from an offset ring, with a window and a door, and their floor in a group',
        async draw(core) {
            const ring = await walls(core);
            await ok(core.run('push', { face: ring, distance: 9 * FT }));
            await opening(core, 4, 3, 8, 7);
            await opening(core, 12, 0, 15, 7);
        },
    },
    'gable-with-round-cut': {
        holds: 'A gabled building that a round hole goes through, below the eaves',
        async draw(core) {
            await gable(core);
            const face = faceToward(core, FRONT).id,
                hole = { center: ft(10, 0, 4), radius: 1.5 * FT, normal: FRONT, face };
            const [round] = (await ok(core.run('circle', hole))).faces;
            await ok(core.run('push', { face: round, distance: -14 * FT }));
        },
    },
    'molding-around-a-roof': {
        holds: 'A profile led around the edge of a roof, which closes on itself',
        async draw(core) {
            const [roof] = (await ok(core.run('rectangle', { corners: level(0, 0, 12, 8) }))).faces;
            const points = [ft(6, 0, 0), ft(6, 0, 1), ft(6, -1, 1), ft(6, -1, 0)];
            const [profile] = (await ok(core.run('line', { points, closed: true }))).faces;
            const path = core.faces().find((f) => f.id === roof).edges;
            await ok(core.run('followMe', { path, profile }));
        },
    },
    'group-cut-by-a-group': {
        holds: 'A solid that another one was subtracted from',
        async draw(core) {
            const other = await boxGroup(core, 6, 2, 10, 6, 8),
                instance = await boxGroup(core, 0, 0, 8, 8, 5);
            await ok(core.run('boolean', { kind: 'subtract', instance, other }));
        },
    },
    'rectangle-at-a-corner': {
        holds: 'A box, and a rectangle that touches it at one corner, in a group of its own',
        async draw(core) {
            await box(core, 0, 0, 4, 4, 4);
            await ok(core.run('rectangle', { corners: level(4, 4, 8, 8) }));
        },
    },
    'row-of-five': {
        holds: 'A group and four copies of it in a row',
        async draw(core) {
            const first = await boxGroup(core, 0, 0, 4, 4, 4);
            await ok(core.run('transform', { id: 'copy', instances: [first], matrix: moveBy(6, 0, 0), copy: true }));
            const matrices = [1, 2, 3, 4].map((k) => moveBy(6 * k, 0, 0));
            await ok(core.run('arrayCopies', { follows: 'copy', matrices }));
        },
    },
    studio: {
        holds: 'The sample building: a gabled studio with openings, a porch on four posts, and paint',
        draw: (core) => ok(core.openSample()),
    },
    'walls-around-a-divided-floor': {
        holds: 'Walls around a floor of two rooms, one painted: the rooms share a group, so that the walls close',
        async draw(core) {
            const ring = await walls(core, async () => {
                const { faces } = await ok(core.run('line', { points: [ft(10, 0.5, 0), ft(10, 13.5, 0)] }));
                await ok(core.run('paint', { faces: faces.slice(0, 1), color: WOOD }));
            });
            await ok(core.run('push', { face: ring, distance: 9 * FT }));
        },
    },
    'turned-mirrored-and-stretched': {
        holds: 'A lean-to with a painted roof, and copies of it that are turned, mirrored, stretched, and leaned over',
        async draw(core) {
            await box(core, 0, 0, 6, 4, 5);
            const back = core.edges().find((e) => [e.start, e.end].every(([, y, z]) => y > 3.9 * FT && z > 4.9 * FT));
            await ok(core.run('transform', { entities: [back.id], matrix: moveBy(0, 0, 3) }));
            const roof = core.faces().find((f) => f.normal[2] > 0.5 && f.normal[2] < 0.99);
            await ok(core.run('paint', { faces: [roof.id], color: TILE }));
            await opening(core, 1, 1, 3, 3, { depth: 1 });
            const first = await group(core);
            const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
            await copy(core, first, [cos, sin, 0, 0, -sin, cos, 0, 0, 0, 0, 1, 0, ...ft(12, 0, 0), 1]);
            await copy(core, first, [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...ft(-2, 0, 0), 1]);
            await copy(core, first, [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, ...ft(0, 10, 0), 1]);
            await copy(core, first, [1, 0, 0, 0, 0, cos, sin, 0, 0, -sin, cos, 0, ...ft(0, 20, 0), 1]);
        },
    },
    'painted-plan-with-loose-lines': {
        holds: 'A plan in the making: painted rooms, a low wall, a round table, and loose lines and an arc',
        async draw(core) {
            await ok(core.run('rectangle', { corners: level(0, 0, 24, 16) }));
            await ok(core.run('line', { points: [ft(10, 0, 0), ft(10, 16, 0)] }));
            await ok(core.run('line', { points: [ft(10, 9, 0), ft(24, 9, 0)] }));
            for (const [i, color] of [BLUE, WOOD, TILE].entries())
                await ok(core.run('paint', { faces: [core.faces()[i].id], color }));
            await box(core, 30, 0, 31, 12, 3);
            await ok(core.run('circle', { center: ft(5, 8, 2.5), radius: 2 * FT, normal: UP }));
            await ok(core.run('line', { points: [ft(0, -3, 0), ft(24, -3, 0), ft(24, -3, 8)] }));
            await ok(core.run('arc', { start: ft(-3, 0, 0), end: ft(-3, 16, 0), bulge: ft(-6, 8, 0) }));
        },
    },
    'open-tray': {
        holds: 'A box whose lid was erased, which is no solid',
        async draw(core) {
            await box(core, 0, 0, 6, 4, 1);
            await ok(core.run('erase', { entities: [faceToward(core, UP).id] }));
        },
    },
    'far-from-the-origin': {
        holds: 'A wall with a window, at the coordinates of a national map: 448 km east and 5,411 km north',
        async draw(core) {
            const [x, y] = [448_000 / FT, 5_411_000 / FT];
            await box(core, x, y, x + 20, y + 1, 9);
            await opening(core, x + 4, 3, x + 8, 7, { y, depth: 1 });
        },
    },
    'small-pin': {
        holds: 'A hinge pin of 3 mm by 20 mm, with a head',
        async draw(core) {
            /** Draws a round face at this height, and pushes it up. */
            const disk = async (z, radius, height) => {
                // a round side has no normal
                const host = core.faces().find((f) => f.normal?.[2] > 0.99)?.id,
                    circle = { center: [0, 0, z], radius, normal: UP, face: host };
                const [face] = (await ok(core.run('circle', circle))).faces,
                    up = Math.sign(core.faces().find((f) => f.id === face).normal[2]);
                await ok(core.run('push', { face, distance: up * height }));
            };
            await disk(0, 0.003, 0.002);
            await disk(0.002, 0.0015, 0.02);
        },
    },
    'large-site': {
        holds: 'A site of 2 km by 1.5 km with a slope, and forty towers that share a group',
        async draw(core) {
            const km = 1000 / FT;
            await box(core, 0, 0, 2 * km, 1.5 * km, 0.05 * km);
            const side = core.edges().find((e) => [e.start, e.end].every(([x, , z]) => x > 1999 && z > 49));
            await ok(core.run('transform', { entities: [side.id], matrix: moveBy(0, 0, 0.1 * km) }));
            await ok(core.run('paint', { faces: core.faces().map((f) => f.id), color: '#7a8f5a' }));
            const z = 0.2 * km;
            const [face] = (await ok(core.run('rectangle', { corners: level(0, 0, 100, 60, z) }))).faces;
            const up = core.faces().find((f) => f.id === face).normal[2];
            await ok(core.run('push', { face, distance: Math.sign(up) * 400 * FT }));
            const tower = core.faces().filter((f) => f.outline.every((p) => p[2] > 199));
            const { instance } = await ok(core.run('makeGroup', { faces: tower.map((f) => f.id) }));
            await ok(
                core.run('transform', { id: 'copy', instances: [instance], matrix: moveBy(500, 0, 0), copy: true }),
            );
            const matrices = Array.from({ length: 39 }, (_, i) =>
                moveBy(500 * ((i + 1) % 8), 600 * Math.floor((i + 1) / 8), 0),
            );
            await ok(core.run('arrayCopies', { follows: 'copy', matrices }));
        },
    },
    'folded-screen': {
        holds: 'A screen folded like a fan, drawn as one outline and pushed up: the most faces here in one solid',
        async draw(core) {
            const folds = Array.from({ length: 120 }, (_, i) => [0.5 * i, i % 2 ? 1 : 0]);
            const points = [...folds, ...folds.map(([x, y]) => [x, y + 0.25]).reverse()].map(([x, y]) => ft(x, y, 0));
            const [face] = (await ok(core.run('line', { points, closed: true }))).faces,
                up = Math.sign(core.faces()[0].normal[2]);
            await ok(core.run('push', { face, distance: up * 8 * FT }));
        },
    },
};
