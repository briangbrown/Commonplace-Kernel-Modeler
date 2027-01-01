// Clicks while a group is edited reach that group, and a tool says when a face is in a group (D001-9, FEAT-20, UX-6).
import { expect, test } from './app.mjs';

/** Opens the sample and edits the group "Floor", which lies under the faded roof. */
async function editFloor(app) {
    await app.open('?sample');
    await app.page.locator('#outline button', { hasText: 'Floor' }).dispatchEvent('dblclick');
    await app.drawn();
}
const floor = async (app) => (await app.model()).groups.find((g) => g.name === 'Floor');
/** 25 points, evenly spaced on the top of the floor as it is now. */
async function gridOf(app) {
    const { box } = await floor(app);
    return Array.from({ length: 25 }, (_, i) => [
        box[0] + ((box[3] - box[0]) * ((i % 5) + 0.5)) / 5,
        box[1] + ((box[4] - box[1]) * (Math.floor(i / 5) + 0.5)) / 5,
        box[5],
    ]);
}

for (const view of ['iso', 'top']) {
    test(`from ${view}, all 25 clicks on the edited floor select it, through the faded roof`, async ({ app }) => {
        await editFloor(app);
        await app.view(view);
        const reached = [];
        for (const p of await gridOf(app)) {
            await app.click(p);
            reached.push(await app.info());
            await app.press('Escape');
        }
        expect(reached).toEqual(Array(25).fill(expect.stringMatching(/^Face\|Area165\.00 ft²/)));
        expect((await app.session()).editing).not.toBe(null);
    });

    test(`from ${view}, all 25 clicks of Push/Pull reach the edited floor, through the faded roof`, async ({ app }) => {
        await editFloor(app);
        await app.view(view);
        await app.press('p');
        const was = (await floor(app)).volume;
        for (let i = 0; i < 25; i++) {
            await app.click((await gridOf(app))[i]);
            await app.type('1"');
        }
        expect((await floor(app)).volume - was, '25 pushes of an inch').toBeCloseTo((165 * 25) / 12, 2);
    });
}

test('each tool that takes a face takes the one of the edited group, and not the faded one before it', async ({
    app,
}) => {
    await editFloor(app);
    await app.view('top');
    const p = [8, 3, 0.25],
        q = [11, 4, 0.25];
    const faces = async () => (await floor(app)).faces;
    await app.press('f');
    await app.click(p);
    await app.type(`1'`);
    expect(await faces(), 'Offset').toBe(7);
    for (const [key, size] of [
        ['r', `2',1'`],
        ['c', `1'`],
    ]) {
        await app.press('Control+z', key);
        await app.click(p);
        await app.hover(q);
        await app.type(size);
        const m = await floor(app);
        expect([m.faces, m.box[5]], `${key} draws on the floor`).toEqual([7, expect.closeTo(0.25, 6)]);
    }
    await app.press('Control+z', 'b');
    await app.click(p);
    const painted = (await app.parts()).find((part) => part.name === 'Floor');
    expect(
        [...painted.colors.values()].filter((c) => c === '#c96f4a'),
        'Paint',
    ).toHaveLength(1);
    await app.press('e');
    await app.click(p);
    expect(await faces(), 'Eraser').toBe(5);
    await app.press('Control+z', 't');
    await app.click(p);
    await app.click(q);
    expect(await app.status(), 'Tape Measure stays level').toMatch(/^Distance .*blue 0"\)$/);
    await app.press('Space');
    await app.click([8, 0.5, 0.25]);
    await app.press('w');
    await app.click(p);
    expect(await app.status(), 'Follow Me took the face as its profile').not.toMatch(/Click the profile|not in/);
});

test('while a group is edited, faded parts give snaps, and do not hide its own corners', async ({ app }) => {
    await editFloor(app);
    await app.press('l');
    await app.hover([17, -1, 8]);
    expect(await app.snap(), 'a corner of the faded roof').toBe('Endpoint');
    await app.hover([0.5, 11.5, 0.25]);
    expect(await app.snap(), 'a corner of the floor behind a faded wall').toBe('Endpoint');
    await app.view('front');
    await app.hover([2.7, 3, 10.8]);
    expect(await app.snap(), 'the faded roof, with nothing of the floor behind it').toBe('On Face');
});

/** Edits a slab of 8 by 8 by 1 feet, which reaches past a second group on it: a box of 2 feet from [3,3,1] to [5,5,3]. */
async function editSlabUnderBox(app) {
    await app.open();
    await app.box(8, 8, 1);
    await app.press('Control+a', 'g', 'Escape', 'r');
    await app.click([3, 3, 1]);
    await app.hover([4.5, 4.5, 1]);
    await app.type(`2',2'`);
    await app.press('p');
    await app.click([4, 4, 1]);
    await app.hover([4, 4, 2]);
    await app.type(`2'`);
    await app.press('Space', 'Control+a', 'g', 'Escape');
    await app.page.locator('#outline button').first().dispatchEvent('dblclick');
    await app.drawn();
}
const boxes = async (app) => (await app.model()).groups.map((g) => g.box.map((v) => +v.toFixed(4)));

for (const view of ['iso', 'top']) {
    test(`from ${view}, a push in a group ends flush with a faded face that the group lies behind`, async ({ app }) => {
        await editSlabUnderBox(app);
        await app.view(view);
        await app.press('p');
        await app.click([1, 1, 1]);
        for (const p of [
            [3.6, 3.6, 3],
            [4.3, 4.2, 3],
            [4, 4, 3],
        ]) {
            await app.hover(p);
            expect.soft(await app.snap(), p.join()).toBe('Flush with Face');
        }
        await app.click([4, 4, 3]);
        expect((await boxes(app))[0]).toEqual([0, 0, 0, 8, 8, 3]);
    });
}

test('a rectangle from the edge of a faded wall lies in the wall, also with the edited group behind it', async ({
    app,
}) => {
    await editSlabUnderBox(app);
    await app.press('r');
    await app.click([4.9, 3, 2]); // snaps to the middle of the upright edge at [5,3]
    await app.hover([4, 3, 2.7]);
    await app.type(`1',1'`);
    const slab = (await app.model()).groups[0];
    expect(slab.faces, 'a face more').toBe(7);
    expect((await boxes(app))[0], 'from the middle of the wall up').toEqual([0, 0, 0, 8, 8, 3]);
});

test('a double-click beside the edited group leaves it, also on a faded part', async ({ app }) => {
    await editFloor(app);
    await app.click([8, -2.5, 7.9]);
    expect((await app.session()).editing, 'one click does not').not.toBe(null);
    await app.click([8, -2.5, 7.9], { count: 2 });
    expect((await app.session()).editing).toBe(null);
});

const GROUPED = 'This face is in the group “Roof”. Double-click it to edit the group.';
for (const [key, name] of [
    ['p', 'Push/Pull'],
    ['f', 'Offset'],
]) {
    test(`${name} on a face in a group names the group, and a double-click leads into it`, async ({ app }) => {
        await app.open('?sample');
        await app.press(key);
        await app.click([8, 2, 10.2]);
        expect(await app.session()).toMatchObject({ editing: null, undo: 0, status: { text: GROUPED } });
        await app.click([8, 2, 10.2], { count: 2 });
        expect((await app.session()).editing).not.toBe(null);
        await app.click([8, 2, 10.2]);
        await app.type('1"');
        expect((await app.session()).undo, 'now the tool works on it').toBe(1);
        await app.view('top');
        await app.click([8, -3, 7.9]);
        expect(await app.status(), 'a face outside that group').toBe(
            'This face is not in “Roof”, the group you are editing. Leave that group to work on it.',
        );
    });
}

test('Follow Me names the group of a profile, and of a path', async ({ app }) => {
    await app.open('?sample');
    await app.lines([
        [
            [20, 0, 0],
            [26, 0, 0],
        ],
    ]);
    await app.view('fit');
    await app.click([23, 0, 0]);
    await app.press('w');
    await app.click([8, 2, 10.2]);
    expect(await app.status()).toBe(GROUPED);
    await app.press('Space');
    await app.click([8, 2, 10.2]);
    await app.press('w');
    expect(await app.status()).toBe(
        '“Roof” is a group. Double-click it with Select to edit it, then select the path inside it.',
    );
});

test('the name of a group shows as text in a message', async ({ app, page }) => {
    await app.open('?sample');
    await app.click([8, 2, 10.2]);
    await page.fill('#group-name', '<b>Big</b> roof');
    await app.press('Enter', 'p');
    await app.click([8, 2, 10.2]);
    expect(await app.status()).toBe(GROUPED.replace('Roof', '<b>Big</b> roof'));
    await expect(page.locator('#status *')).toHaveCount(0);
});

test('Subtract with groups that do not overlap is refused by name, and keeps both', async ({ app }) => {
    await app.open('?sample');
    await app.click([8, 2, 10.2]);
    await app.click([6, -4.5, 0.5], { hold: 'Shift' });
    const before = await app.contents();
    await app.command('g-subtract');
    expect(await app.session()).toMatchObject({
        undo: 0,
        status: {
            text: 'Nothing changed: “Porch deck” cuts nothing out of “Roof”, because they do not overlap.',
            error: true,
        },
    });
    expect((await app.model()).groups).toHaveLength(8);
    expect(await app.contents()).toEqual(before);
});

test('Line goes on along edges that are there, without a step for each, and around a face it ends', async ({ app }) => {
    await app.open();
    await app.rectangle(6, 4);
    await app.press('l');
    for (const p of [
        [0, 0, 0],
        [6, 0, 0],
        [6, 4, 0],
    ])
        await app.click(p);
    expect(await app.session()).toMatchObject({
        undo: 1,
        status: { text: 'That line is there already, so nothing changed.', error: false },
    });
    await app.click([0, 0, 0]);
    expect(await app.model(), 'the chain went on across the face').toMatchObject({ faces: 2, edges: 5 });
    await app.press('Control+z');
    for (const p of [
        [0, 0, 0],
        [6, 0, 0],
        [6, 4, 0],
        [0, 4, 0],
        [0, 0, 0],
    ])
        await app.click(p);
    expect(await app.session()).toMatchObject({ undo: 1, status: { text: 'That face is there already.' } });
    expect(await app.model()).toMatchObject({ faces: 1, edges: 4, groups: [] });
});
