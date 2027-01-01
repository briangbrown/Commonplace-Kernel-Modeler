// What Plumbline does to a model, in short: the kernel floor check saves each of these models (D011).
// A kernel verb that app.js uses and no scenario calls fails tests/kernel-floor.test.mjs. A new edit that calls a verb
// in another way, for another kind of record, needs a scenario too, and nothing notices when it is missing.
import { box, boxGroup, FT, faceToward, ft, level, moveBy, ok, UP } from '../core/helpers.mjs';

const along = (core) => core.edges().map((e) => e.id);
/** A standing square across the X axis, one foot each way. */
const profile = [ft(0, -1, -1), ft(0, 1, -1), ft(0, 1, 1), ft(0, -1, 1)];
const onTop = { center: ft(3, 3, 4), radius: FT, normal: UP };

/** { name: edits }, each on a new, empty document. */
export const scenarios = {
    async 'loose lines and an arc'(core) {
        await ok(core.run('line', { points: [ft(0, 0, 0), ft(4, 0, 0), ft(4, 3, 1)] }));
        await ok(core.run('arc', { start: ft(8, 0, 0), end: ft(12, 0, 0), bulge: ft(10, 1, 0) }));
    },
    async 'a wall with a window'(core) {
        await box(core, 0, 0, 20, 1, 9);
        const corners = [ft(4, 0, 3), ft(8, 0, 3), ft(8, 0, 7), ft(4, 0, 7)];
        const [face] = (await ok(core.run('rectangle', { corners }))).faces;
        await ok(core.run('push', { face, distance: -FT }));
    },
    async 'walls from an offset ring'(core) {
        await ok(core.run('rectangle', { corners: level(0, 0, 20, 14) }));
        await ok(core.run('inset', { face: faceToward(core, UP).id, distance: 0.5 * FT }));
        await ok(core.run('push', { face: core.faces().find((f) => f.holes.length).id, distance: 9 * FT }));
    },
    async 'a cylinder on a box'(core) {
        await box(core, 0, 0, 6, 6, 4);
        const [face] = (await ok(core.run('circle', { ...onTop, face: faceToward(core, UP).id }))).faces;
        await ok(core.run('push', { face, distance: 2 * FT }));
    },
    async 'a slope, and a face without its solid'(core) {
        await box(core, 0, 0, 6, 6, 4);
        const ridge = (await ok(core.run('line', { points: [ft(0, 3, 4), ft(6, 3, 4)] }))).edges;
        await ok(core.run('transform', { entities: ridge, matrix: moveBy(0, 0, 2) }));
        await ok(core.run('erase', { entities: [faceToward(core, [1, 0, 0]).id] }));
    },
    async 'groups: painted, stretched, turned, made unique and exploded'(core) {
        const first = await boxGroup(core, 0, 0, 4, 4, 4);
        await ok(core.run('paint', { instances: [first], color: '#336699' }));
        const copy = async (matrix) =>
            (await ok(core.run('transform', { instances: [first], matrix, copy: true }))).instances[0];
        await copy([2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1]);
        const turned = await copy([0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 20, 0, 0, 1]);
        await ok(core.run('makeUnique', { instance: turned }));
        await ok(core.run('explode', { instance: first }));
        await ok(core.run('explode', { instance: turned }));
    },
    async 'a box united with another'(core) {
        await combined(core, 'unite');
    },
    async 'a box cut by an ellipse'(core) {
        await combined(core, 'subtract');
    },
    async 'what a box and an ellipse share'(core) {
        await combined(core, 'intersect');
    },
    async 'a square led around a corner'(core) {
        await ok(core.run('line', { points: [ft(0, 0, 0), ft(10, 0, 0), ft(10, 10, 0)] }));
        const path = along(core),
            [face] = (await ok(core.run('rectangle', { corners: profile }))).faces;
        await ok(core.run('followMe', { path, profile: face }));
    },
    async 'the sample building, opened again and changed'(core) {
        await ok(core.openSample());
        await ok(core.open(core.save()));
        await ok(core.run('push', { face: faceToward(core, UP).id, distance: FT }));
    },
};

/** A box and a second solid across one of its edges: a box to unite, otherwise a cylinder that was stretched into an ellipse. */
async function combined(core, kind) {
    const instance = await boxGroup(core, 0, 0, 6, 6, 6);
    let other;
    if (kind === 'unite') other = await boxGroup(core, 4, 4, 8, 8, 8);
    else {
        const [face] = (await ok(core.run('circle', { ...onTop, center: ft(6, 6, -1) }))).faces;
        const up = core.faces().find((f) => f.id === face).normal[2] > 0 ? 1 : -1;
        await ok(core.run('push', { face, distance: up * 9 * FT }));
        other = (await ok(core.run('makeGroup', { faces: core.faces().map((f) => f.id) }))).instance;
        const stretched = [1.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -3 * FT, 0, 0, 1];
        await ok(core.run('transform', { instances: [other], matrix: stretched }));
    }
    await ok(core.run('boolean', { kind, instance, other }));
}
