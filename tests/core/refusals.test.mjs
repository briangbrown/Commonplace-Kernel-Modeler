// A refused edit says which edit it was and why, as data and not only in words (D003). The operation names its edit and its
// verb to the adapter, and a wrong name that the adapter knows would give a wrong code without a sound.
import assert from 'node:assert/strict';
import test from 'node:test';
import { K } from '../../src/packages.ts';
import { box, boxGroup, FT, faceToward, ft, level, moveBy, ok, UP } from './helpers.mjs';
import { createCore } from './seam.mjs';

/** What an edit answers that must be refused. @returns {Promise<{ ok: boolean, message: string, error?: any }>} */
const refused = async (core, name, options) => {
    const r = await core.run(name, options);
    assert.equal(r.ok, false, name);
    return r;
};

test('a push and an inset that go too far are refused with their own codes and the length that works', async () => {
    const core = await createCore();
    await box(core, 0, 0, 4, 4, 3);
    const face = faceToward(core, UP).id;
    for (const [name, feet, code, limit] of /** @type {[string, number, string, number?][]} */ ([
        ['push', -5, 'geometry.too-far', 3],
        ['inset', 5, 'geometry.inset-too-deep', 2],
        ['push', 0, 'geometry.distance-too-small'],
    ])) {
        const { message, error } = await refused(core, name, { face, distance: feet * FT });
        assert.deepEqual([error?.code, error?.kind], [code, 'geometry'], name);
        assert.equal(message, error.kernel.message, 'the user reads the words of the kernel');
        assert.equal(error.data.limit?.toFixed(6), limit && (limit * FT).toFixed(6), name);
    }
});

test('a refusal of the application itself carries no code yet', async () => {
    const core = await createCore();
    assert.equal('error' in (await core.run('makeGroup', {})), false);
});

/** A kernel whose verbs refuse with the code `too-far` while `refuses.now` is set, and the names of those it was asked for. */
function refusingKernel() {
    const refuses = { now: false },
        asked = [];
    const guard = (names, from, prefix = '') =>
        Object.fromEntries(
            names.map((name) => [
                name,
                async (...args) => {
                    if (!refuses.now) return from[name](...args);
                    asked.push(prefix + name);
                    return { ok: false, error: { code: 'too-far', message: `No ${prefix}${name}.` }, notices: [] };
                },
            ]),
        );
    const verbs = ['offset', 'transformEntities', 'erase', 'insert', 'unite', 'subtract', 'intersect'],
        draw = guard(['line', 'rectangle', 'circle', 'arcTwoPoint'], K.draw, 'draw.');
    return { kernel: { ...K, ...guard(verbs, K), draw: { ...K.draw, ...draw } }, refuses, asked };
}

test('each operation names the verb that it runs, and its edit', async () => {
    const { kernel, refuses, asked } = refusingKernel(),
        core = await createCore({ kernel }),
        alone = await createCore({ kernel });
    const [a, b] = [await boxGroup(core, 0, 0, 4, 4, 4), await boxGroup(core, 2, 2, 6, 6, 4)],
        only = await boxGroup(alone, 0, 0, 4, 4, 4);
    await box(core, 20, 0, 24, 4, 4);
    const faces = core.faces().map((f) => f.id),
        face = faceToward(core, UP).id,
        points = [ft(30, 0, 0), ft(34, 0, 0), ft(34, 4, 0)];
    const { edges } = await ok(core.run('line', { points }));
    refuses.now = true;
    const far = 'geometry.too-far';
    for (const [name, options, verb, code = far, on = core] of /** @type {[string, any, string, string?, any?][]} */ ([
        ['line', { points: [ft(9, 9, 0), ft(9, 8, 0)] }, 'draw.line'],
        ['closeChainAsGroup', { points, edges }, 'erase'],
        ['rectangle', { corners: level(40, 0, 42, 2) }, 'draw.rectangle'],
        ['circle', { center: ft(40, 0, 0), radius: FT, normal: UP }, 'draw.circle'],
        ['arc', { start: ft(40, 0, 0), end: ft(42, 0, 0), bulge: ft(41, 1, 0) }, 'draw.arcTwoPoint'],
        ['push', { face, distance: FT }, 'offset'],
        ['inset', { face, distance: FT }, 'offset', 'geometry.inset-too-deep'],
        ['transform', { entities: [face], matrix: moveBy(0, 0, 1) }, 'transformEntities', 'geometry.out-of-range'],
        ['erase', { entities: [face] }, 'erase'],
        ['makeGroup', { faces, edges }, 'erase'], // all there is, so nothing is erased from the copy first
        ['boolean', { kind: 'unite', instance: a, other: b }, 'unite'],
        ['boolean', { kind: 'subtract', instance: a, other: b }, 'subtract'],
        ['boolean', { kind: 'intersect', instance: a, other: b }, 'intersect'],
        ['explode', { instance: only }, 'insert', far, alone],
    ])) {
        asked.length = 0;
        const { error, message } = await refused(on, name, options);
        assert.equal(asked.at(-1), verb, `${name}: ${message}`);
        assert.deepEqual([error?.code, error?.kernel.verb], [code, verb], `${name} of ${verb}`);
    }
});

test('Explode into a model that holds something names the verb that it runs', async () => {
    const { kernel, refuses, asked } = refusingKernel(),
        core = await createCore({ kernel }),
        instance = await boxGroup(core, 0, 0, 4, 4, 4);
    await box(core, 20, 0, 24, 4, 4);
    refuses.now = true;
    const { error } = await refused(core, 'explode', { instance });
    assert.deepEqual([asked, error?.kernel.verb], [['unite'], 'unite']);
});
