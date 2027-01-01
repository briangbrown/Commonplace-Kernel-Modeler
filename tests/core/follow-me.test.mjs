// What Follow Me refuses before it makes a solid: each in its own words, and without a change. limitations.test.mjs has the
// path with an arc and the one that is not flat, and wrong-results.test.mjs the solids.
import assert from 'node:assert/strict';
import test from 'node:test';
import { everything, FT, ft, ok } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** A square of 2' around the start of a path along red, and square to it. */
const PROFILE = [ft(0, -1, -1), ft(0, 1, -1), ft(0, 1, 1), ft(0, -1, 1)];
const RUN = [
    [0, 0, 0],
    [6, 0, 0],
];

/**
 * Draws runs of straight edges and a profile, and follows all the edges, or those that `pick` takes, with the profile.
 * @param {number[][][]} runs
 */
async function follow(runs, { profile = PROFILE, pick = (/** @type {string[]} */ path) => path } = {}) {
    const core = await createCore();
    for (const run of runs) await ok(core.run('line', { points: run.map((p) => ft(...p)) }));
    const path = pick(core.edges().map((e) => e.id));
    const { faces } = await ok(core.run('rectangle', { corners: profile }));
    return refused(core, { path, profile: faces[0] });
}
/** What Follow Me says to what it refuses. The model and the undo list stay as they are. */
async function refused(core, args) {
    const was = { ...everything(core), history: core.history() };
    const r = await core.run('followMe', args);
    assert.equal(r.ok, false, 'it is refused');
    assert.deepEqual({ ...everything(core), history: core.history() }, was);
    return r.message;
}

test('Follow Me refuses each path that it cannot follow, in its own words, and changes nothing', async () => {
    const branch = [
            [6, 0, 0],
            [6, 6, 0],
        ],
        apart = [
            [20, 20, 0],
            [26, 20, 0],
        ],
        ring = [...apart, [26, 26, 0], [20, 20, 0]];
    const IN_PIECES = 'The path is in several pieces. Select one connected run of edges.';
    assert.equal(
        await follow([RUN], { pick: () => [] }),
        'Select the path first: edges, or a face for its outline.',
        'no path',
    );
    assert.equal(
        await follow([[...RUN, [12, 0, 0]], branch]),
        'The path branches. Select one run of edges.',
        'three edges at one point',
    );
    assert.equal(await follow([RUN, apart]), IN_PIECES, 'two runs');
    assert.equal(await follow([RUN, ring]), IN_PIECES, 'a run and a ring');
    assert.equal(
        await follow([[...RUN, [0, 0.004, 0]]]),
        'The path doubles back on itself.',
        'a corner of almost half a turn',
    );
});

test('Follow Me refuses a profile that is round, or too far inside the corners of its path, and changes nothing', async () => {
    const core = await createCore();
    await ok(core.run('line', { points: RUN.map((p) => ft(...p)) }));
    const path = core.edges().map((e) => e.id);
    const [disk] = (await ok(core.run('circle', { center: ft(20, 0, 0), radius: FT, normal: [0, 0, 1] }))).faces;
    await ok(core.run('push', { face: disk, distance: 3 * FT }));
    const wall = core.faces().find((f) => !f.normal);
    assert.equal(await refused(core, { path, profile: wall.id }), 'The profile must be a flat face.');
    // the steps of this path are 2', and the profile stands 30' to the side
    const steps = [
        [0, 0, 0],
        [2, 0, 0],
        [2, 2, 0],
        [4, 2, 0],
    ];
    assert.equal(
        await follow([steps], { profile: PROFILE.map(([x, y, z]) => [x, y + 30 * FT, z]) }),
        'The profile does not fit around this path, because the solid would run into itself. Draw the profile smaller, or nearer to the path.',
    );
});
