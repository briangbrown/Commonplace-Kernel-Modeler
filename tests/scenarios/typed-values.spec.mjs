// A typed value changes only the edit it was typed for, and the tools forget an edit with the state it was made in (D001-6).
// tests/core/typed-values.test.mjs tests the rule itself, without a page.
import { addressOf, expect, FT, test } from './app.mjs';

const NOT_NOW = /^“.+” is not a value this tool can use right now\.$/;
const ZERO = /^“0” is too small: a size is at least 0\.001 mm\. Type, for example, 12'-6"\.$/;
const NOT_NEWEST = /^That value changed nothing: the edit it was for was refused, undone or followed by another\.$/;

/** Types a value that must be refused, and expects the model and both step lists as they were. */
async function refuses(app, value, message = NOT_NOW) {
    const before = await app.contents(),
        { undo, redo } = await app.session();
    await app.type(value);
    expect(await app.contents(), `${value} changes nothing`).toEqual(before);
    expect(await app.session()).toMatchObject({
        undo,
        redo,
        status: { text: expect.stringMatching(message), error: true },
    });
}
/** Copies all of the 4' cube at the origin 10' along red. The Move tool stays active. */
async function copyCube(app) {
    await app.click([2, 0, 2], { count: 3 });
    await app.press('m');
    await app.click([0, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    await app.view('fit');
}
/** Draws that cube, and then copies it. */
async function cubeAndCopy(app) {
    await app.open();
    await app.box(4, 4, 4);
    await copyCube(app);
}
/**
 * Opens a file with that cube, loose, and a group of the same cube 10' along red. Their faces have the same ids, because a
 * copy of loose shapes was a group until version 0.1.3.
 */
async function cubeAndTwin(app) {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g');
    const file = await app.contents(),
        [{ mesh, colors }] = file.defs;
    file.root = { mesh, colors };
    file.insts[0].matrix[12] += 10 * FT;
    await app.openFile({
        name: 'twins.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
    });
    await app.view('fit');
}
/** Draws a profile for Follow Me, 1' square, and then a path of two edges from its corner at 0, `y`, 0. */
async function profileAndPath(app, y = 0) {
    await app.lines([
        [
            [0, y, 0],
            [0, y + 1, 0],
            [0, y + 1, 1],
            [0, y, 1],
            [0, y, 0],
        ],
        [
            [0, y, 0],
            [10, y, 0],
            [10, y + 6, 0],
        ],
    ]);
    await app.view('fit');
}
/** Selects that path and chooses Follow Me. */
async function followPath(app, y = 0) {
    await app.press('Space');
    await app.click([5, y, 0]);
    await app.click([10, y + 3, 0], { hold: 'Shift' });
    await app.press('w');
    expect(await app.status()).toBe('Path: 2 edges. Now click the profile face.');
}
const volumes = async (app) => {
    const m = await app.model();
    return [m, ...m.groups].map((p) => +p.volume.toFixed(4));
};
/** Where the loose cubes begin along red, when nothing is in a group. */
async function along(app) {
    const [{ q }, ...groups] = await app.parts();
    expect(groups).toEqual([]);
    const begin = (body) => Math.min(...body.vertexIds.map((id) => q.position(id)[0])) / FT;
    return q
        .bodies()
        .map((body) => +begin(body).toFixed(4))
        .sort((a, b) => a - b);
}

test('a count typed after the copy was undone is refused, and the view still follows the model', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 2, 4]);
    await app.press('m');
    await app.click([2, 2, 4], { hold: 'Control' });
    await app.press('ArrowUp');
    await app.hover([2, 2, 5]);
    await app.type(`3'`);
    expect(await app.model(), 'the top, copied').toMatchObject({ groups: [], faces: 7 });
    await app.press('Space', 'Control+z', 'm');
    await refuses(app, '3x');
    await app.press('r');
    await app.click([1, 1, 4]);
    await app.hover([2, 2, 4]);
    await app.type(`2',2'`);
    await app.press('Space');
    await app.click([2, 2, 4]);
    expect(await app.info(), 'the face drawn after it is in the view').toMatch(/Area4\.00 ft²/);
});

test('a count typed after New is refused: no copy of the model before it', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 0, 2], { count: 3 });
    await app.press('g', 'm');
    await app.click([0, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    await app.command('new');
    await refuses(app, '3x');
    expect(await app.model()).toMatchObject({ faces: 0, groups: [] });
});

// The group shares the ids of its faces with the loose cube, so a height without its group would find the cube's top.
for (const { pushed, keys, typed } of [
    { pushed: `1'`, keys: ['Escape'], typed: `2'` },
    { pushed: `2'`, keys: ['Escape', 'Escape'], typed: `3'` },
]) {
    test(`after a push of ${pushed} inside a copy, a height typed outside it changes neither the copy nor the original`, async ({
        app,
    }) => {
        await cubeAndTwin(app);
        await app.press('Escape', 'Space');
        await app.click([12, 0, 2], { count: 2 });
        await app.press('p');
        await app.click([12, 2, 4]);
        await app.nudge(0, -60);
        await app.type(pushed);
        const after = await volumes(app);
        expect(after, 'the push changed the copy').toEqual([64, 64 + 16 * parseInt(pushed, 10)]);
        await app.press(...keys);
        expect((await app.session()).editing).toBe(null);
        await refuses(app, typed);
        expect(await volumes(app)).toEqual(after);
    });
}

test('a distance typed after an undo with another tool does not replace the move before it', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 0, 2], { count: 3 });
    await app.press('g', 'm');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`5'`);
    await app.view('fit');
    await app.click([5, 0, 0]);
    await app.press('ArrowUp');
    await app.hover([5, 0, 2]);
    await app.type(`3'`);
    await app.press('Space', 'Control+z', 'm');
    await refuses(app, `2'`);
    expect(
        (await app.model()).groups[0].box.map((c) => +c.toFixed(4)),
        'still moved along red alone',
    ).toEqual([5, 0, 0, 9, 4, 4]);
});

test('a line begun before New is not continued in the new model', async ({ app }) => {
    await app.open();
    await app.press('l');
    await app.click([0, 0, 0]);
    await app.hover([3, 1, 0]);
    await app.command('new');
    await app.hover([4, 1, 0]);
    await refuses(app, `3'`);
});

test('Follow Me asks for a path again once an undo took it away', async ({ app }) => {
    await app.open();
    await profileAndPath(app);
    await followPath(app);
    await app.press('Control+z');
    const before = await app.contents();
    await app.click([0, 0.6, 0.6]);
    expect(await app.status()).toMatch(/^Select the path first/);
    expect(await app.contents()).toEqual(before);
});

test('a path chosen outside a group is not followed inside it', async ({ app, page }) => {
    await app.open();
    await profileAndPath(app);
    await app.press('Control+a', 'm');
    await app.click([0, 0, 0], { hold: 'Control' });
    await app.press('ArrowLeft');
    await app.hover([0, 3, 0]);
    await app.type(`10'`);
    await app.press('g'); // the copy is selected
    await app.view('fit');
    await followPath(app);
    await page.click('#outline .orow');
    await app.command('g-edit');
    expect(await app.status()).toContain('Editing “Group”');
    const before = await app.contents();
    await app.click([0, 10.6, 0.6]);
    expect(await app.status()).toMatch(/^Select the path first/);
    expect(await app.contents()).toEqual(before);
});

for (const { event, happens } of [
    { event: 'New', happens: (app) => app.command('new') },
    { event: 'an undo', happens: (app) => app.press('Control+z') },
]) {
    test(`a measurement begun before ${event} is not continued after it`, async ({ app }) => {
        await app.open();
        await app.box(4, 4, 4);
        await app.press('t');
        await app.click([0, 0, 4]);
        await happens(app);
        await app.click([4, 0, 0]);
        expect(await app.status(), 'the first point of a new measurement').not.toMatch(/^Distance/);
        await app.click([0, 0, 0]);
        expect(await app.status()).toMatch(/^Distance/);
    });
}

test('an undo while the Eraser is pressed calls the erasing off', async ({ app, page }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('e');
    await app.hover([2, 0, 0]);
    await page.mouse.down();
    await app.press('Control+z');
    const before = await app.contents();
    await page.mouse.up();
    await app.drawn();
    expect(await app.contents(), 'the edge under the pointer is still there').toEqual(before);
    expect(await app.session()).toMatchObject({ undo: 1, redo: 1 });
});

test('the grips of Scale go with the group that an undo took away', async ({ app, page }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 0, 2], { count: 3 });
    await app.press('g', 's');
    await expect(page.locator('.grip')).toHaveCount(14);
    await app.press('Control+z');
    expect(await app.model()).toMatchObject({ faces: 6, groups: [] });
    expect(await app.status()).toBe('Undo: Make group');
    await expect(page.locator('.grip')).toHaveCount(0);
});

test('after a refused distance or angle, the next one still corrects the same edit', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 2, 4]);
    await app.press('m');
    await app.click([2, 2, 4]);
    await app.press('ArrowUp');
    await app.hover([2, 2, 5]);
    await app.type(`1'`);
    await refuses(app, '0', /moves nothing/);
    await app.type(`2'`);
    expect(await volumes(app)).toEqual([96]);
    await app.press('Control+z', 'q', 'ArrowRight'); // turn the top about its middle, around red
    await app.click([2, 2, 4]);
    await app.press('ArrowDown');
    await app.click([2, 3.5, 4]);
    await app.hover([2, 3.5, 4.5]);
    await app.type('30');
    await refuses(app, '0', /moves nothing/);
    await app.type('60');
    // the middle is as exact as the pointer, which in WebKit knows only whole pixels
    const [half] = await volumes(app);
    expect(half, 'half as high: the cosine of 60°').toBeCloseTo(48, 0);
    expect((await app.session()).undo, 'the rectangle, the push and the turn').toBe(3);
});

test('a copy takes a distance, then counts, and after a count no distance', async ({ app }) => {
    await cubeAndCopy(app);
    const { undo } = await app.session();
    await app.type(`5'`);
    expect([await along(app), (await app.session()).undo], 'the copy, corrected').toEqual([[0, 5], undo]);
    await app.type('x3');
    expect([await along(app), (await app.session()).undo], 'three copies, one step more').toEqual([
        [0, 5, 10, 15],
        undo + 1,
    ]);
    await app.type('/2');
    expect(
        [await along(app), (await app.session()).undo],
        'two copies in their place, and in that of the step',
    ).toEqual([[0, 2.5, 5], undo + 1]);
    await refuses(app, `6'`, NOT_NEWEST);
    await app.press('Space', 'e');
    await app.click([0, 2, 4]); // an edit of another tool
    await app.press('m');
    await refuses(app, '4x', NOT_NEWEST);
});

test('a count is refused with its reason: nothing was copied, or it is out of range', async ({ app }) => {
    const copyFirst = /^Copy first \(hold Ctrl or Option\), then type a count such as 5x\.$/;
    await app.open();
    await app.box(4, 4, 4);
    for (const key of ['m', 'q']) {
        await app.press('Control+a', key);
        await app.click([2, 0, 4]);
        if (key === 'q') await app.click([4, 0, 4]);
        for (const count of ['5x', 'x5', '/5']) {
            await refuses(app, count, copyFirst);
            await app.press('Escape');
        }
        await app.press('Escape');
    }
    await copyCube(app);
    for (const count of ['501x', '0x', '/0']) {
        await refuses(app, count, /^“.+” is no count: one goes from 1 to 500\. Type, for example, 5x or \/5\.$/);
        await app.press('Escape');
    }
    await app.type('2x');
    expect(await along(app)).toEqual([0, 10, 20]);
});

test('a factor of zero is refused with an example', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g', 's');
    await app.click([4, 0, 4]);
    for (const factor of ['0', '-2']) {
        await refuses(app, factor, /^A factor is above zero\. Type, for example, 1\.5\.$/);
        await app.press('Escape');
    }
});

test('after a count that reaches too far, a smaller one still follows the copy', async ({ app }) => {
    const far = 999_985_000,
        x = far / FT;
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g');
    await app.openFar(far);
    await app.press('Control+a', 'm');
    await app.click([x, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([x + 3, 0, 0]);
    await app.type('10000m');
    const { undo } = await app.session();
    await refuses(app, '2x', /^That reaches more than 1,000,000 km/);
    await app.type('/2');
    expect([(await app.model()).groups.length, (await app.session()).undo], 'two copies, one step more').toEqual([
        3,
        undo + 1,
    ]);
});

test('a height of zero is refused, and the push stays to be corrected', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('p');
    await app.click([2, 2, 4]);
    await app.nudge(0, -60);
    await refuses(app, '0', ZERO);
    await app.press('Escape'); // empties the box: a refused text stays in it
    await app.type(`1'`);
    await refuses(app, '0', ZERO);
    await app.press('Escape');
    await app.type(`2'`);
    expect(await volumes(app)).toEqual([96]);
});

test('walls that a negative height turned down stay down when a later height is refused', async ({ app }) => {
    await app.open();
    await app.rectangle(20, 14);
    await app.press('f');
    await app.click([2, 7, 0]);
    await app.hover([3, 7, 0]);
    await app.type('6"');
    await app.press('p');
    await app.click([0.25, 7, 0]);
    await app.nudge(0, -60);
    await app.type(`3'`);
    await app.type(`-4'`);
    const { box } = await app.model();
    expect([box[2], box[5]].map((z) => +z.toFixed(4))).toEqual([-4, 0]);
    await app.type('0.001mm'); // refused at the second kernel step, so the push of -4' runs again
    expect((await app.model()).box).toEqual(box);
    await app.type(`2'`);
    expect((await app.model()).box[2], 'the way it went last').toBeCloseTo(-2, 6);
});

/** Opens Plumbline with a kernel that waits in one verb until `release` is called. The keys pressed meanwhile are faster than the edits. */
async function openSlow(app, verb) {
    await app.page.route(addressOf('kernel.js'), (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `
        export * from '${route.request().url()}?whole';
        import * as kernel from '${route.request().url()}?whole';
        export const ${verb} = async (...given) => { if (!given[2]?.dryRun) await window.held; return kernel.${verb}(...given); };`,
        }),
    );
    await app.open();
    await app.box(4, 4, 4);
    return {
        hold: () =>
            app.page.evaluate(() => {
                window.held = new Promise((done) => {
                    window.release = done;
                });
            }),
        async release() {
            await app.page.evaluate(() => {
                window.release();
            });
            await app.drawn();
        },
    };
}

for (const { heights, volume, went } of [
    { heights: [`1'`, '-0.001mm', `2'`], volume: 96, went: 'up: the second is refused' },
    { heights: [`1'`, `-2'`, `3'`], volume: 16, went: 'down: the second turned it' },
]) {
    test(`heights typed while the push still runs correct it one after another: ${heights.join(', ')}`, async ({
        app,
        page,
    }) => {
        const kernel = await openSlow(app, 'offset');
        await app.press('p');
        await app.click([2, 2, 4]);
        await app.nudge(0, -60);
        await kernel.hold();
        for (const height of heights) {
            await page.keyboard.type(height);
            await page.keyboard.press('Enter');
        }
        expect(await app.session(), 'nothing has run yet').toMatchObject({ undo: 2 });
        await kernel.release();
        expect(await volumes(app), went).toEqual([volume]);
        expect((await app.session()).undo).toBe(3);
    });
}

test('a count typed while the copy still runs comes before the undo that follows it', async ({ app, page }) => {
    const kernel = await openSlow(app, 'erase'); // which takes the rest of the box out of the copy
    await app.click([2, 2, 4]);
    await app.press('m');
    await app.click([2, 2, 4], { hold: 'Control' });
    await app.press('ArrowUp');
    await app.hover([2, 2, 5]);
    await kernel.hold();
    for (const value of [`3'`, '4x']) {
        await page.keyboard.type(value);
        await page.keyboard.press('Enter');
    }
    await page.keyboard.press('Control+z');
    await kernel.release();
    const { groups, faces, box } = await app.model();
    expect([groups.length, faces, +box[5].toFixed(4)], 'the undo took back the count, not the copy').toEqual([0, 7, 7]);
    expect(await app.session()).toMatchObject({ undo: 3, redo: 1, status: { text: 'Undo: Copy array' } });
});

test('a height typed after the push was taken back is refused, even when it is typed before the undo has run', async ({
    app,
    page,
}) => {
    const kernel = await openSlow(app, 'offset');
    const before = await app.contents();
    await app.press('p');
    await app.click([2, 2, 4]);
    await app.nudge(0, -60);
    await kernel.hold();
    await page.keyboard.type(`1'`);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+z');
    await page.keyboard.type(`2'`);
    await page.keyboard.press('Enter');
    await kernel.release();
    expect(await app.contents()).toEqual(before);
    expect(await app.session()).toMatchObject({
        undo: 2,
        redo: 1,
        status: { text: expect.stringMatching(NOT_NEWEST), error: true },
    });
});

test('a push begun in a copy that a waiting count then replaces does not reach the original', async ({ app, page }) => {
    const kernel = await openSlow(app, 'move'); // which puts the copy in its place for STEP
    await cubeAndTwin(app);
    await app.click([12, 0, 2]);
    await app.press('m');
    await app.click([10, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([13, 0, 0]);
    await app.type(`10'`);
    await app.view('fit');
    await app.press('Escape'); // nothing is selected
    const front = await app.at([22, 0, 2]),
        top = await app.at([22, 2, 4]);
    await kernel.hold();
    await page.click('[data-cmd="step"]');
    await page.keyboard.type('2x');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await page.mouse.click(front.x, front.y, { clickCount: 2 });
    expect(await app.status()).toContain('Editing “Group”');
    await page.keyboard.press('p');
    await page.mouse.click(top.x, top.y);
    await page.mouse.move(top.x, top.y - 60);
    await kernel.release();
    expect(await app.session(), 'the count took the edited copy away').toMatchObject({ editing: null });
    await refuses(app, `2'`);
    expect(await volumes(app)).toEqual([64, 64, 64, 64]);
});

test('a path that an undo takes away before Follow Me runs does not come back', async ({ app, page }) => {
    const kernel = await openSlow(app, 'move'); // which puts the copy in its place for STEP
    await copyCube(app);
    await profileAndPath(app, -8);
    await followPath(app, -8);
    const profile = await app.at([0, -7.4, 0.6]);
    await kernel.hold();
    await page.click('[data-cmd="step"]');
    await page.keyboard.press('Control+z');
    await page.mouse.click(profile.x, profile.y);
    await kernel.release();
    const before = await app.contents();
    expect(await app.session(), 'the undo alone').toMatchObject({ redo: 1, status: { error: true } });
    await app.click([0, -7.4, 0.6]);
    expect(await app.status()).toMatch(/^Select the path first/);
    expect(await app.contents()).toEqual(before);
});

// A step of each tool whose box keeps its size after the step, on a cube of 4', up to the moment when a size is typed. Then
// what is typed, and how the box shows it.
/** @type {[string, string[], (app: any) => Promise<void>, string, string][]} */
const STEPS = [
    ['Push/Pull', ['p'], (app) => app.drag([2, 2, 4], [2, 2, 5]), `2'`, `2'`],
    ['Move', ['Control+a', 'm'], (app) => app.drag([4, 0, 4], [4, 0, 5]), `2'`, `2'`],
    ['Rotate', ['Control+a', 'q'], (app) => app.click([2, 2, 4]).then(() => turn(app)), '20', '20.0°'],
    ['Offset', ['f'], (app) => app.click([2, 2, 4]).then(() => app.hover([3.2, 2, 4])), `1'`, `1'`],
    ['Scale', ['Control+a', 's'], (app) => app.click([4, 0, 4]).then(() => app.hover([5, -1, 5])), '2', '2.00'],
];
/** The rest of a turn: the direction to begin with, and the one to end with. */
async function turn(app) {
    await app.click([4, 2, 4]);
    await app.click([4, 4, 4]);
}
for (const [name, keys, step, typed, shown] of STEPS)
    test(`${name}: the box shows the size that was typed, and no longer the one that the pointer had`, async ({
        app,
        page,
    }) => {
        const box = page.locator('#vcb');
        await app.open();
        await app.box(4, 4, 4);
        for (const key of keys) await app.press(key);
        await step(app);
        await expect(box).not.toHaveText(shown);
        await app.type(typed);
        await expect(box).toHaveText(shown);
    });
