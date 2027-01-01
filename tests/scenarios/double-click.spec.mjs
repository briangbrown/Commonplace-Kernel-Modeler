// A double-click in Push/Pull and Offset repeats the last distance, or does nothing, however much the hand moves between
// its two clicks (D015-2). The clock of the page stands still while the clicks are made, so a slow machine makes them
// neither slower nor faster.
import { expect, FT, test } from './app.mjs';
import { openForReplay, touching } from './recording.mjs';

const GAPS = [0, 1, 3, 5]; // pixels between two clicks
const volume = async (app) => +(await app.model()).volume.toFixed(3);
const undos = async (app) => (await app.session()).undo;
/** What the faces measure that offsets left inside the faces of a box of 4 feet, in square feet: no ring, and no whole side. */
async function inner(app) {
    const [{ q }] = await app.parts();
    return q
        .faceIds()
        .filter((id) => !q.face(id).holes.length)
        .map((id) => +(q.massProperties({ faceIds: [id] }).area / FT ** 2).toFixed(2))
        .filter((area) => area < 16);
}

/** Does something with the mouse or a finger in no time at all, so that no click before or after it joins one in it. */
async function quickly(app, action) {
    const { clock, mouse } = app.page;
    await clock.pauseAt((await app.page.evaluate(() => Date.now())) + 60_000);
    await action(mouse);
    await clock.runFor(400);
    await clock.resume();
    await app.drawn();
}
/** Two clicks on a model point, with so many pixels between them on the screen. */
async function doubleClick(app, p, gap = 3) {
    const { x, y } = await app.at(p);
    await quickly(app, async (mouse) => {
        await mouse.click(x, y);
        await app.page.clock.runFor(150);
        await mouse.click(x, y - gap);
    });
}
/** Pushes or offsets the face at a model point by a typed distance. The pointer moves by pixels, to say which way. */
async function typed(app, p, text, [dx, dy] = [0, -40]) {
    await app.click(p);
    await app.nudge(dx, dy);
    await app.type(text);
}
/** What each gap leaves, each from the same start. */
async function atEachGap(app, p, read) {
    const found = [],
        before = await undos(app);
    for (const gap of GAPS) {
        await doubleClick(app, p, gap);
        found.push(await read(app));
        if ((await undos(app)) > before) await app.press('Control+z');
    }
    return found;
}

/** @type {[string, number[], number[], [number, number]][]} */
const FACES = [
    ['a top', [2, 2, 4], [2, 2, 5], [0, -40]],
    ['a side', [4, 2, 2], [5, 2, 2], [40, 0]],
];
for (const [name, face, pushed, outward] of FACES) {
    test(`Push/Pull: a double-click on ${name} repeats the last push, or does nothing`, async ({ app }) => {
        await openForReplay(app);
        await app.box(4, 4, 4);
        await app.press('p');
        expect.soft(await atEachGap(app, face, volume), 'no push to repeat').toEqual(GAPS.map(() => 64));
        expect.soft(await undos(app), 'no edit was made').toBe(2);
        await typed(app, face, `1'`, outward);
        expect(await volume(app), 'one foot').toBe(80);
        expect(await atEachGap(app, pushed, volume), 'one foot more').toEqual(GAPS.map(() => 96));
    });

    test(`Offset: a double-click on ${name} repeats the last offset, or does nothing`, async ({ app }) => {
        await openForReplay(app);
        await app.box(4, 4, 4);
        await app.press('f');
        expect(await atEachGap(app, face, undos), 'no offset to repeat').toEqual(GAPS.map(() => 2));
        await typed(app, face, `6"`, [5, 0]);
        expect(await inner(app), 'a ring of 6 inches').toEqual([9]);
        expect(await atEachGap(app, face, inner), 'another inside it').toEqual(GAPS.map(() => [4]));
    });
}

test('two quick clicks far apart are a push, and a second click at its end begins no other', async ({ app }) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('p');
    const { x, y } = await app.at([2, 2, 4]);
    await quickly(app, async (mouse) => {
        await mouse.click(x, y);
        await mouse.move(x, y - 50, { steps: 3 });
        await mouse.click(x, y - 50);
        await mouse.click(x, y - 50);
    });
    const after = await volume(app);
    expect(after, 'pulled up').toBeGreaterThan(70);
    await app.nudge(0, -60);
    await app.type(`1'`);
    expect(await volume(app), 'the distance corrects that push, as no other is in progress').toBe(80);
});

test('two quick drags from one place are two pushes', async ({ app }) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('p');
    const { x, y } = await app.at([2, 2, 4]);
    await quickly(app, async (mouse) => {
        for (const _ of [1, 2]) {
            await mouse.move(x, y);
            await mouse.down();
            await mouse.move(x, y - 30, { steps: 4 });
            await mouse.up();
        }
    });
    expect(await undos(app), 'the box and two pushes').toBe(4);
});

test('a tap and a quick drag from the same place are a push, and two taps repeat it', { tag: '@touch' }, async ({
    app,
}) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('p');
    await typed(app, [2, 2, 4], `1'`);
    const touch = await touching(app.page);
    const tap = async (x, y, ...over) => {
        await touch('touchStart', [[x, y]]);
        for (const dy of over) await touch('touchMove', [[x, y + dy]]);
        await touch('touchEnd', []);
    };
    const { x, y } = await app.at([2, 2, 5]);
    await quickly(app, async () => {
        await tap(x, y);
        await tap(x, y + 2, -10, -25);
    });
    expect(await undos(app)).toBe(4);
    const dragged = await volume(app);
    expect(dragged, 'aimed by the drag, and no foot more').toBeGreaterThan(81);
    expect(dragged, 'aimed by the drag, and no foot more').not.toBeCloseTo(96, 1);
    await app.press('Control+z');
    await typed(app, [2, 2, 5], `2'`);
    await app.view('fit');
    const top = await app.at([2, 2, 7]);
    await quickly(app, async () => {
        await tap(top.x, top.y);
        await tap(top.x, top.y + 5);
    });
    expect(await volume(app), 'two feet more').toBe(144);
});

test('a distance is repeated as it was: inward, in other units, and after clicks that pushed nothing', async ({
    app,
}) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('p');
    await typed(app, [2, 2, 4], `6"`, [0, 40]);
    expect(await volume(app), 'down').toBe(56);
    await app.page.selectOption('#units', 'm');
    await doubleClick(app, [2, 2, 3.5]);
    expect(await volume(app), 'six inches down again').toBe(48);
    expect(await app.page.locator('#vcb').textContent(), 'the distance that was repeated').toMatch(/^0\.152/);
    const { x, y } = await app.at([2, 2, 3]);
    await quickly(app, (mouse) => mouse.click(x, y));
    await quickly(app, (mouse) => mouse.click(x, y));
    expect(await volume(app), 'two slow clicks are a push of nothing').toBe(48);
    await app.page.keyboard.type('3'); // and a value that is not finished
    await doubleClick(app, [2, 2, 3]);
    expect(await volume(app), 'and again').toBe(40);
});

test('a refused repeat changes nothing, and the distance is still there for another face', async ({ app }) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('f');
    await typed(app, [2, 2, 4], `1.5'`, [5, 0]);
    const before = await undos(app);
    await doubleClick(app, [2, 2, 4]);
    expect(await undos(app), 'the inner face is one foot wide').toBe(before);
    expect((await app.session()).status.error, 'and it says so').toBe(true);
    await doubleClick(app, [4, 2, 2]);
    expect(await undos(app), 'the side has room for it').toBe(before + 1);
    expect(await inner(app)).toEqual([1, 1]);
    await typed(app, [2, 0, 2], `9'`, [5, 0]);
    expect((await app.session()).status.error, 'no side has room for nine feet').toBe(true);
    await doubleClick(app, [2, 0, 2]);
    expect(await undos(app), 'the distance before the refused one').toBe(before + 2);
    expect(await inner(app)).toEqual([1, 1, 1]);
});

for (const [key, name] of [
    ['p', 'Push/Pull'],
    ['f', 'Offset'],
]) {
    test(`${name}: after a click that misses the face, a quick click or drag on it begins a step`, async ({ app }) => {
        await openForReplay(app);
        await app.box(4, 4, 4);
        await app.press(key);
        const { x, y } = await app.at([2, 0, 0]); // on the lower edge of the front: two pixels below it there is no face
        await quickly(app, async (mouse) => {
            await mouse.click(x, y + 2);
            await mouse.click(x, y - 2);
        });
        await app.hover([2, 0, 2]);
        await app.type(`6"`);
        expect(await undos(app), 'the click began a step').toBe(3);
        await app.press('Control+z');
        await quickly(app, async (mouse) => {
            await mouse.click(x, y + 2);
            await mouse.move(x, y - 2);
            await mouse.down();
            await mouse.move(x, y - 30, { steps: 4 });
            await mouse.up();
        });
        expect(await undos(app), 'the drag was a step').toBe(3);
    });
}

for (const [key, name] of [
    ['p', 'Push/Pull'],
    ['f', 'Offset'],
]) {
    test(`${name}: only a double-click on a group enters it, and no click that begins or ends a step`, async ({
        app,
    }) => {
        await openForReplay(app);
        await app.box(8, 8, 1);
        await app.press('Control+a', 'g', 'Escape');
        await app.box(4, 4, 4); // stands in the group, whose top shows around it
        await app.press(key);
        const editing = async () => (await app.session()).editing;
        const { x, y } = await app.at([4, 2, 1]); // on the lower edge of a wall: the group shows below it
        await quickly(app, async (mouse) => {
            await mouse.click(x, y + 2);
            await mouse.click(x, y - 2);
        });
        const before = await undos(app);
        await app.hover([4, 2, 2.5]);
        await app.type(`3"`);
        expect([await editing(), await undos(app)], 'the second click began a step').toEqual([null, before + 1]);
        await app.click([4, 1, 3]);
        const { x: endX, y: endY } = await app.at([5, 1, 1]);
        await quickly(app, async (mouse) => {
            await mouse.click(endX, endY);
            await mouse.click(endX, endY);
        });
        expect(await editing(), 'the first click ended a step').toBe(null);
        await doubleClick(app, [7.5, 1, 1]);
        expect(await editing(), 'a double-click on the group').not.toBe(null);
    });
}

test('a click that selects a face, P, and a click right after it begin a push', async ({ app }) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('Space');
    const { x, y } = await app.at([2, 2, 4]);
    await quickly(app, async (mouse) => {
        await mouse.click(x, y);
        await app.page.keyboard.press('p');
        await mouse.click(x, y);
    });
    await app.nudge(0, -40);
    await app.type(`1'`);
    expect(await volume(app)).toBe(80);
});

test('a push is repeated in a group, by the same distance', async ({ app }) => {
    await openForReplay(app);
    await app.box(4, 4, 4);
    await app.press('p');
    await typed(app, [2, 2, 4], `1'`);
    await app.press('Control+a', 'g', 'Space');
    await app.click([2, 2, 5], { count: 2 });
    await app.press('p');
    await doubleClick(app, [2, 2, 5]);
    expect((await app.model()).groups[0].volume, 'one foot more').toBeCloseTo(96, 3);
});
