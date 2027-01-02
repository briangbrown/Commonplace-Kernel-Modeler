// Undo and redo lead only to states that existed, whatever was refused in between (D001-5).
// tests/core/undo.test.mjs walks through full undo lists, which takes long in a page.
import { addressOf, expect, FT, K, test } from './app.mjs';

/** Everything in the document but its ids, which are new when an operation runs again: shape, paint, names and places. */
async function look(app) {
    return (await app.parts()).map(({ name, matrix, q, colors }) => {
        const at = (v) =>
                q
                    .position(v)
                    .map((c) => +c.toFixed(6) + 0)
                    .join(),
            ring = (vs) => vs.map(at).sort().join(' ');
        const faces = q.faceIds().map((id) => {
            const f = q.face(id);
            return [ring(f.outline), ...f.holes.map(ring).sort(), colors.get(id) ?? 'no paint'].join(' | ');
        });
        return {
            name,
            matrix,
            faces: faces.sort(),
            edges: q
                .edgeIds()
                .map((id) => ring([q.edge(id).start, q.edge(id).end]))
                .sort(),
        };
    });
}
/** Undoes every step and makes every step again, and expects the states that were noted, the newest last. */
async function bothEnds(app, states) {
    const { undo } = await app.session();
    expect(await look(app), 'the model as it stands').toEqual(states.at(-1));
    for (let i = 1; i <= undo; i++) {
        await app.press('Control+z');
        expect(await look(app), `undo ${i} of ${undo}`).toEqual(states.at(-1 - i));
    }
    for (let i = undo - 1; i >= 0; i--) {
        await app.press('Control+y');
        expect(await look(app), `redo ${undo - i} of ${undo}`).toEqual(states.at(-1 - i));
    }
}

/** A file with a 40' by 40' face that has this many 2' by 2' outlines drawn on it, each filled by a face of its own. */
async function facade(count) {
    await K.loadKernel();
    const model = new K.Model();
    const at = (x, y) => /** @type {K.Point3} */ ([x * FT, y * FT, 0]);
    const draw = (x, y, size) =>
        K.draw.rectangle(model, { corners: [at(x, y), at(x + size, y), at(x + size, y + size), at(x, y + size)] });
    for (let i = 0; i < count; i++) await draw(1 + (i % 10) * 3.9, 1 + Math.floor(i / 10) * 3.9, 2);
    await draw(0, 0, 40); // last, which takes the kernel a quarter of the time
    const file = {
        app: 'plumbline',
        version: 1,
        units: 'ftin',
        root: { mesh: K.saveModel(model), colors: [] },
        defs: [],
        insts: [],
    };
    return { name: 'facade.plumbline.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) };
}
async function pushFacade(app, feet) {
    const [{ q }] = await app.parts();
    return app.run('push', { face: q.faceIds().find((id) => q.face(id).holes.length), distance: feet * FT });
}
const TOO_SMALL = 1e-6; // the kernel takes a push of a millionth of a foot for zero, and refuses it
const REFUSED = 'Offset needs a distance other than zero.';
const lines = (count) =>
    Array.from({ length: count }, (_, i) => [
        [50 + i, 0, 0],
        [50 + i, 1, 0],
    ]);

test('direct: on a model restored from storage, a push with 60 filled holes makes one solid and undoes', async ({
    app,
}) => {
    await app.open('');
    await app.openFile(await facade(60));
    await app.reload();
    const before = await look(app);
    expect((await pushFacade(app, 3)).ok).toBe(true);
    expect(await app.session()).toMatchObject({
        undo: 1,
        status: {
            text: 'The 60 faces inside the ring were moved into one group, “Floor”, so the walls close into a solid.',
            error: false,
        },
    });
    const m = await app.model();
    expect(m, 'one closed solid').toMatchObject({ solids: 1, open: 0 });
    expect(m.volume).toBeCloseTo((40 * 40 - 60 * 4) * 3, 3);
    expect(
        m.groups.map((g) => [g.name, g.faces]),
        'the 60 faces are in one group',
    ).toEqual([['Floor', 60]]);
    await bothEnds(app, [before, await look(app)]);
});

test('walls keep their height, their floor and their undo steps when typed heights are refused', async ({ app }) => {
    await app.open();
    const states = [await look(app)],
        note = async () => states.push(await look(app));
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([6, 4, 0]);
    await app.type(`20',14'`);
    await note();
    await app.view('fit');
    await app.press('f');
    await app.click([2, 7, 0]);
    await app.hover([3, 7, 0]);
    await app.type('6"');
    await note();
    await app.press('p');
    await app.click([0.25, 7, 0]);
    await app.nudge(0, -60);
    await app.type(`9'`);
    await note();
    for (const height of ['0.001mm', '-0.001mm']) {
        // refused at the second kernel step, once the floor is out
        await app.type(height);
        expect(await app.session(), height).toMatchObject({ undo: 3, redo: 0, status: { text: REFUSED, error: true } });
        expect((await app.model()).volume, height).toBeCloseTo(297, 2);
    }
    await bothEnds(app, states);
});

test('after a refused height, the next one still corrects the same push', async ({ app }) => {
    await app.open();
    await app.rectangle(20, 14);
    await app.press('f');
    await app.click([2, 7, 0]);
    await app.hover([3, 7, 0]);
    await app.type('6"');
    const before = await look(app);
    await app.press('p');
    await app.click([0.25, 7, 0]);
    await app.nudge(0, -60);
    await app.type(`9'`);
    await app.type('0.001mm');
    await app.type(`4'`);
    const m = await app.model();
    expect(m.volume, '33 square feet of wall, 4 feet high').toBeCloseTo(132, 2);
    expect(
        m.groups.map((g) => g.name),
        'one floor',
    ).toEqual(['Floor']);
    expect((await app.session()).undo).toBe(3);
    await app.press('Control+z');
    expect(await look(app), 'undo takes back the push').toEqual(before);
});

test('a refused height is forgotten: the next one goes the same way, and a double-click repeats the last push', async ({
    app,
}) => {
    await app.open();
    await app.rectangle(4, 4);
    await app.press('p');
    await app.click([2, 2, 0]);
    await app.nudge(0, -60);
    await app.type(`3'`);
    await app.type('-0.001mm');
    expect(await app.status()).toBe(REFUSED);
    await app.type(`2'`);
    expect((await app.model()).box[5], 'still up').toBeCloseTo(2, 6);
    await app.type('0.001mm');
    await app.click([2, 2, 2], { count: 2 });
    expect((await app.model()).box[5], 'two feet more').toBeCloseTo(4, 6);
    await app.view('fit');
    await app.click([1, 1, 4]);
    await app.nudge(0, -60);
    await app.type('0.001mm'); // refused as a push of its own
    await app.click([3, 3, 4], { count: 2 });
    expect((await app.model()).box, 'and two feet more').toEqual([0, 0, 0, 4, 4, 6].map((c) => expect.closeTo(c, 6)));
});

test('a height refused at its first step brings the push back as it was, ids included', async ({ app }) => {
    await app.open();
    const states = [await look(app)];
    await app.rectangle(4, 4);
    states.push(await look(app));
    await app.press('p');
    await app.click([2, 2, 0]);
    await app.nudge(0, -60);
    await app.type(`3'`);
    states.push(await look(app));
    const before = await app.contents();
    await app.type('0.001mm');
    await app.type('0.001mm');
    expect(await app.status()).toBe(REFUSED);
    expect(await app.contents()).toEqual(before);
    await bothEnds(app, states);
});

test('a typed distance that finds nothing to move leaves the move it would replace', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Space');
    await app.click([2, 0, 2], { count: 3 });
    await app.press('g');
    await app.click([2, 0, 2], { count: 2 }); // into the group
    await app.click([2, 2, 4]);
    await app.press('m');
    await app.click([2, 2, 4]);
    await app.press('ArrowUp');
    await app.hover([2, 2, 5]);
    await app.type(`1'`);
    await app.press('Escape', 'Escape'); // out of the group, where the moved face is not
    const before = await app.contents(),
        { undo } = await app.session();
    await app.type(`2'`);
    expect(await app.contents()).toEqual(before);
    expect((await app.session()).undo).toBe(undo);
});

test('direct: after an undo, an edit refused halfway leaves no wrong step to redo', async ({ app }) => {
    await app.open();
    await app.openFile(await facade(2));
    await pushFacade(app, 3);
    await app.press('Control+z');
    const before = await look(app);
    expect((await pushFacade(app, TOO_SMALL)).ok).toBe(false);
    expect(await app.session()).toMatchObject({
        redo: 0,
        status: { text: `${REFUSED} What you had undone can no longer be redone.`, error: true },
    });
    await app.press('Control+y');
    expect(await look(app), 'redo finds nothing').toEqual(before);
});

test('an edit that takes several kernel steps is one of the 48 that Undo goes back', async ({ app }) => {
    await app.open();
    await app.lines(lines(46));
    await app.rectangle(20, 14);
    await app.lines([
        [
            [1, 1, 0],
            [19, 1, 0],
            [19, 13, 0],
            [1, 13, 0],
            [1, 1, 0],
        ],
    ]);
    await app.press('p');
    await app.click([0.5, 7, 0]); // the floor inside goes into a group of its own first
    await app.nudge(0, -40);
    await app.type(`2'`);
    expect(await app.session()).toMatchObject({
        undo: 48,
        status: {
            text: 'The face inside the ring was moved into its own group, “Floor”, so the walls close into a solid.',
            error: false,
        },
    });
});

test('direct: the faces inside a pushed ring share one group, which keeps their paint and can be edited', async ({
    app,
}) => {
    await app.open();
    await app.openFile(await facade(3));
    const states = [await look(app)],
        note = async () => states.push(await look(app));
    await app.page.click('[data-color="#7a8f5a"]');
    await app.click([2, 2, 0]);
    await note();
    await pushFacade(app, -1);
    await note(); // down, so that the faces inside stay in sight
    expect((await app.model()).groups.map((g) => [g.name, g.faces])).toEqual([['Floor', 3]]);
    expect([...(await app.parts())[1].colors.values()], 'the paint went with its face').toEqual(['#7a8f5a']);
    await app.press('Space');
    await app.view('top'); // where the small face is large enough to click beside its edges
    await app.click([5.9, 2, 0], { count: 2 });
    expect(await app.status()).toContain('Editing “Floor”');
    await app.view('iso');
    await app.press('p');
    await app.click([5.9, 2, 0]);
    await app.nudge(0, -40);
    await app.type(`2'`);
    await note();
    expect((await app.model()).groups[0], 'one of the three faces is a solid now').toMatchObject({
        faces: 8,
        solids: 1,
        open: 2,
    });
    for (const i of [2, 1, 0]) {
        await app.press('Control+z');
        expect(await look(app), `undo to state ${i}`).toEqual(states[i]);
    }
    for (const i of [1, 2, 3]) {
        await app.press('Control+y');
        expect(await look(app), `redo to state ${i}`).toEqual(states[i]);
    }
});

/** Opens Plumbline with a kernel that answers `false` once to `undo` or `redo` when `forget` says so. */
async function openForgetful(app) {
    await app.page.route(addressOf('kernel.js'), (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `
        export * from '${route.request().url()}?whole';
        import * as kernel from '${route.request().url()}?whole';
        const answer = (name) => (model) => { if (window.forgets !== name) return kernel[name](model); window.forgets = ''; return false; };
        export const undo = answer('undo'), redo = answer('redo');`,
        }),
    );
    await app.open();
}
const forget = (app, name) =>
    app.page.evaluate((n) => {
        window.forgets = n;
    }, name);

for (const [name, key] of [
    ['undo', 'Control+z'],
    ['redo', 'Control+y'],
]) {
    test(`direct: when the kernel cannot ${name} a step, the model stays, both lists are cleared and the user is told`, async ({
        app,
    }) => {
        await openForgetful(app);
        await app.openFile(await facade(2));
        await pushFacade(app, 3);
        await app.press('Control+z');
        if (name === 'undo') await app.press('Control+y');
        const before = await app.contents();
        await forget(app, name);
        await app.press(key);
        expect(await app.contents(), 'the model').toEqual(before);
        expect(await app.session()).toMatchObject({
            undo: 0,
            redo: 0,
            status: {
                text: 'The undo list no longer matched the model, so it was cleared. The model stays as you see it.',
                error: true,
            },
        });
    });
}

test('when the kernel cannot redo the push that a refused height was to correct, the push is made again', async ({
    app,
}) => {
    await openForgetful(app);
    const states = [await look(app)];
    await app.rectangle(4, 4);
    states.push(await look(app));
    await app.press('p');
    await app.click([2, 2, 0]);
    await app.nudge(0, -60);
    await app.type(`3'`);
    states.push(await look(app));
    await forget(app, 'redo');
    await app.type('0.001mm');
    expect((await app.session()).undo).toBe(2);
    await bothEnds(app, states);
});
