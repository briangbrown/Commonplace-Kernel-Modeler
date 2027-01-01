// Slips of the hand that must not change the model (D001-8): fingers that turn the view, a key that is held, a stray
// digit, Delete while a value is typed. The input comes from tests/recordings/, as recording.mjs plays it.
import { expect, test } from './app.mjs';
import { openForReplay, replay, touching } from './recording.mjs';

const box = (page) => page.locator('#vcb');
const volume = async (app) => +(await app.model()).volume.toFixed(2);
/** What a slip may not change: the model, its units, what is selected, and what there is to undo. */
async function kept(app) {
    const { selection, undo, redo } = await app.session();
    return { contents: await app.contents(), selection, undo, redo };
}
/** Puts one finger on a model point, slides it over others if there are any, and lifts it. */
async function finger(app, from, ...over) {
    const touch = await touching(app.page),
        at = async (p) => {
            const { x, y } = await app.at(p);
            return [[x, y]];
        };
    await touch('touchStart', await at(from));
    for (const p of over) await touch('touchMove', await at(p));
    await touch('touchEnd', []);
    await app.drawn();
}
/** Plays recordings in which the fingers mean the view, or are taken away. None may change anything, or show an edit. */
async function keepsAll(app, ...names) {
    const all = async () => ({
        ...(await kept(app)),
        status: await app.status(),
        measured: await box(app.page).textContent(),
    });
    const before = await all();
    for (const name of names) {
        await replay(app, name);
        expect(await all(), name).toEqual(before);
    }
}

// For each tool: the keys that choose it, the points that begin its step on a box of 6' by 4' by 3', the one that ends
// it, and the edits that makes. In each recording the first finger lands on the front of the box.
/** @type {[string, string[], number[][], number[], number][]} */
const TOOLS = [
    ['Select', ['Space'], [], [3, 2, 3], 0],
    ['Eraser', ['e'], [], [3, 2, 3], 1],
    ['Paint', ['b'], [], [3, 2, 3], 1],
    ['Line', ['l'], [[0, 0, 3]], [6, 4, 3], 1],
    ['Rectangle', ['r'], [[1, 1, 3]], [4, 3, 3], 1],
    ['Circle', ['c'], [[3, 2, 3]], [4, 2, 3], 1],
    [
        'Arc',
        ['a'],
        [
            [1, 1, 3],
            [5, 1, 3],
        ],
        [3, 3, 3],
        1,
    ],
    ['Push/Pull', ['p'], [[3, 2, 3]], [3, 0, 1.5], 1],
    ['Offset', ['f'], [[3, 2, 3]], [2, 1, 3], 1],
    ['Move', ['Control+a', 'm'], [[6, 0, 3]], [6, 0, 0], 1],
    [
        'Rotate',
        ['Control+a', 'q'],
        [
            [3, 2, 3],
            [5, 2, 3],
        ],
        [3.5, 3.5, 3],
        1,
    ],
    ['Scale', ['Control+a', 's'], [[6, 0, 3]], [4, 1.3, 2], 1],
    ['Scale with nothing selected', ['s'], [], [3, 2, 3], 0],
    ['Tape Measure', ['t'], [[0, 0, 3]], [6, 0, 3], 0],
];
for (const [name, keys, begin, end, edits] of TOOLS)
    test(`${name}: fingers that turn the view change nothing, and the tool goes on where it was`, {
        tag: '@touch',
    }, async ({ app }) => {
        await openForReplay(app);
        await app.box(6, 4, 3);
        const { undo } = await app.session();
        await app.press(...keys);
        await keepsAll(app, 'two-fingers-turn-the-view', 'second-finger-during-a-drag', 'fingers-taken-by-the-system');
        for (const view of ['iso', 'fit']) await app.view(view);
        for (const p of begin) await finger(app, p);
        await keepsAll(app, 'second-finger-during-a-drag', 'three-fingers-and-one-again');
        for (const view of ['iso', 'fit']) await app.view(view);
        const before = await kept(app);
        await finger(app, end);
        expect((await app.session()).undo, 'one more tap ends the step').toBe(undo + edits);
        if (!edits) expect([await kept(app), await app.status()]).not.toEqual([before, '']);
    });

test('a rectangle begun before two fingers turn the view keeps its first corner', { tag: '@touch' }, async ({
    app,
}) => {
    await openForReplay(app);
    await app.press('r');
    await finger(app, [0, 0, 0]);
    const origin = await app.screenOf([0, 0, 0]);
    await replay(app, 'two-fingers-turn-the-view');
    expect(await app.model()).toMatchObject({ faces: 0, edges: 0 });
    expect(await app.screenOf([0, 0, 0]), 'the view turned').not.toEqual(origin);
    await finger(app, [5, 3, 0]);
    const { faces, box } = await app.model();
    expect([faces, box.map((c) => +c.toFixed(3))]).toEqual([1, [0, 0, 0, 5, 3, 0]]);
});

// The first finger of this recording slides down the front of the box, which would aim Push/Pull inward and Line along it.
test('a size typed after two fingers turned the view pulls the face outward, as it does without them', {
    tag: '@touch',
}, async ({ app }) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    await app.press('p');
    await finger(app, [3, 2, 3]);
    await keepsAll(app, 'second-finger-during-a-drag', 'two-fingers-turn-the-view');
    await app.type(`1'`);
    expect(await volume(app)).toBe(96);
});

test('a line begun before two fingers turned the view has no direction yet, so a length is refused', {
    tag: '@touch',
}, async ({ app }) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    await app.press('l');
    await finger(app, [0, 0, 3]);
    await keepsAll(app, 'two-fingers-turn-the-view', 'second-finger-during-a-drag');
    const before = await kept(app);
    await app.type(`1'`);
    expect(await kept(app)).toEqual(before);
    expect(await app.status()).toContain('is not a value this tool can use right now.');
});

test('two fingers that turn the view leave a move where the mouse aimed it', { tag: '@touch' }, async ({ app }) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'm');
    await app.click([6, 0, 3]);
    await app.hover([6, 0, 1]);
    await expect(box(app.page)).toHaveText(`2'`);
    await keepsAll(app, 'two-fingers-turn-the-view', 'second-finger-during-a-drag');
    await app.type(`2'`);
    expect((await app.model()).groups[0].box.map((c) => +c.toFixed(3))).toEqual([0, 0, -2, 6, 4, 1]);
});

for (const [name, keys, start] of /** @type {[string, string[], number[]][]} */ ([
    ['Push/Pull', ['p'], [3, 2, 3]],
    ['Move', ['Control+a', 'm'], [6, 0, 3]],
    ['Scale', ['Control+a', 's'], [6, 0, 3]],
]))
    test(`${name}: a drag that the system takes away leaves no trace in the picture`, { tag: '@touch' }, async ({
        app,
        page,
    }) => {
        await openForReplay(app);
        await app.box(6, 4, 3);
        await app.press(...keys);
        await finger(app, start);
        const picture = async () => app.screen(await page.locator('#view').boundingBox()),
            before = await picture();
        await replay(app, 'fingers-taken-by-the-system');
        expect((await picture()).equals(before)).toBe(true);
    });

test('a finger that trembles as it taps places one end of a line, and the next tap the other', {
    tag: '@touch',
}, async ({ app }) => {
    await openForReplay(app);
    await app.press('l');
    await replay(app, 'two-taps-that-tremble');
    expect([(await app.model()).edges, (await app.session()).undo], 'one line between the taps').toEqual([1, 1]);
});

// A distance that is typed while the finger still aims ends the step, so the finger has nothing left to place.
for (const [name, keys, start, aim] of /** @type {[string, string[], number[], number[]][]} */ ([
    ['Push/Pull', ['p'], [3, 2, 3], [3, 0, 3]],
    ['Move', ['Control+a', 'm'], [6, 0, 3], [6, 0, 1]],
    ['Line', ['l'], [0, 0, 3], [6, 0, 3]],
]))
    test(`${name}: after a size typed while a finger aims, lifting it does nothing more`, { tag: '@touch' }, async ({
        app,
        page,
    }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press(...keys);
        await finger(app, start);
        const touch = await touching(page),
            a = await app.at([3, 1, 3]),
            b = await app.at(aim);
        await touch('touchStart', [[a.x, a.y]]);
        await touch('touchMove', [[b.x, b.y]]);
        await app.drawn();
        const { undo } = await app.session();
        await app.type(`1'`);
        const typed = await kept(app);
        expect(typed.undo, 'the size is used').toBe(undo + 1);
        await touch('touchEnd', []);
        await app.drawn();
        expect(await kept(app)).toEqual(typed);
        if (name === 'Line') await app.press('Escape'); // its chain goes on from the end of the typed line
        await finger(app, [1, 1, 3]);
        expect((await kept(app)).undo, 'the next tap begins a step').toBe(typed.undo);
    });

test('one finger draws a rectangle, pulls a face, erases edges and selects with a frame', { tag: '@touch' }, async ({
    app,
}) => {
    await app.open();
    await app.press('r');
    await finger(app, [0, 0, 0], [2, 1, 0], [4, 3, 0]);
    expect(
        (await app.model()).box.map((c) => +c.toFixed(3)),
        'from where it landed to where it lifted',
    ).toEqual([0, 0, 0, 4, 3, 0]);
    await app.press('p');
    await finger(app, [2, 1, 0], [2, 1, 1], [2, 1, 2]);
    expect(await app.model(), 'a box').toMatchObject({ faces: 6, solids: 1 });
    await app.press('e');
    await finger(app, [2, 0.5, (await app.model()).box[5]], [2, -0.5, (await app.model()).box[5]]);
    expect((await app.model()).faces, 'a top edge took its two faces').toBe(4);
    await app.press('Space');
    await finger(app, [5, -2, 0], [2, 0, 0], [-1, 4, 0]);
    expect((await app.session()).selection.edges).not.toHaveLength(0);
});

test('a finger acts when it lifts, not when it lands, and not at all when Escape or another tool comes first', {
    tag: '@touch',
}, async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    const touch = await touching(page),
        { x, y } = await app.at([3, 2, 3]),
        before = await kept(app);
    await app.press('b');
    for (const key of ['Escape', 'p', null]) {
        await app.press('b');
        await touch('touchStart', [[x, y]]);
        await app.drawn();
        expect(await kept(app), 'it has only landed').toEqual(before);
        if (key) await app.press(key);
        await touch('touchEnd', []);
        await app.drawn();
        if (key) expect(await kept(app), key).toEqual(before);
    }
    expect((await app.session()).undo, 'painted').toBe(before.undo + 1);
});

test('Escape takes back what a finger has begun, and it places nothing when it lifts', { tag: '@touch' }, async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.click([3, 2, 3]);
    const touch = await touching(page),
        a = await app.at([1, 1, 3]),
        b = await app.at([4, 3, 3]),
        before = await kept(app);
    await app.press('r');
    await touch('touchStart', [[a.x, a.y]]);
    await touch('touchMove', [[b.x, b.y]]);
    await app.press('Escape');
    await touch('touchEnd', []);
    await app.drawn();
    expect(await kept(app), 'the rectangle is gone, and the selection is not').toEqual(before);
    await app.press('b');
    await touch('touchStart', [[a.x, a.y]]);
    await app.press('Escape');
    await touch('touchEnd', []);
    await app.drawn();
    const { selection, ...rest } = await kept(app);
    expect(selection.faces, 'Escape cleared the selection').toHaveLength(0);
    expect(rest, 'and nothing is painted').toMatchObject({ contents: before.contents, undo: before.undo });
    expect((await app.session()).tool).toBe('paint');
});

test('a finger that the canvas loses is not taken for the first of two later', { tag: '@touch' }, async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    const touch = await touching(page),
        { x, y } = await app.at([3, 2, 3]),
        before = await kept(app);
    await page.evaluate(() => {
        const canvas = document.querySelector('#view canvas');
        canvas.addEventListener(
            'pointermove',
            (e) => canvas.releasePointerCapture(/** @type {PointerEvent} */ (e).pointerId),
            {
                once: true,
            },
        );
    });
    await touch('touchStart', [[x, y]]);
    await touch('touchMove', [[x + 30, y]]);
    await touch('touchMove', [[x, 20]]); // over the top bar: from here on the canvas hears nothing of it
    await touch('touchEnd', []);
    await app.drawn();
    expect(await kept(app), 'it did not lift, so it selects nothing').toEqual(before);
    await finger(app, [3, 2, 3]);
    expect((await app.session()).selection.faces, 'the next one is the first again').toHaveLength(1);
});

// ── Ctrl and Option ──

/** Two groups after a copy, one after a move. */
const groups = async (app) => (await app.model()).groups.length;
async function groupedBox(app) {
    await openForReplay(app);
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'm');
}

test('Ctrl held until it repeats, and let go before the second click, copies', async ({ app }) => {
    await groupedBox(app);
    await replay(app, 'control-held-between-clicks');
    expect(await groups(app)).toBe(2);
});

for (const key of ['Control', 'Alt', 'Meta'])
    test(`${key} copies while it is held, and a tap switches copying on and off`, async ({ app, page }) => {
        await groupedBox(app);
        await app.click([6, 0, 3]);
        await app.hover([6, 0, 1]);
        const said = [];
        for (const act of ['down', 'down', 'down', 'up', 'down', 'down', 'up', 'down', 'up', 'down', 'down']) {
            await page.keyboard[act](key);
            said.push(`${act}: ${await app.status()}`);
        }
        expect(said).toEqual([
            ...['down: Copy.', 'down: Copy.', 'down: Copy.', 'up: Copy.'],
            ...['down: Copy.', 'down: Copy.', 'up: Move.'],
            ...['down: Copy.', 'up: Copy.', 'down: Copy.', 'down: Copy.'],
        ]);
        await app.click([6, 0, 0]);
        await page.keyboard.up(key);
        expect(await groups(app), 'it was held at the second click').toBe(2);
    });

for (const { when, hold } of [
    { when: 'pressed before the first click and let go after it', hold: ['first'] },
    { when: 'pressed before the first click and held to the end', hold: ['first', 'second'] },
    { when: 'pressed where the page does not see it, and held at the second click', hold: ['second', 'unseen'] },
])
    test(`Ctrl copies when it is ${when}`, async ({ app, page }) => {
        await groupedBox(app);
        if (hold.includes('unseen'))
            await page.evaluate(() =>
                window.addEventListener('keydown', (e) => e.stopImmediatePropagation(), { capture: true }),
            );
        await app.hover([6, 0, 3]);
        if (hold.includes('first')) await page.keyboard.down('Control');
        await app.click([6, 0, 3]);
        if (!hold.includes('second')) await page.keyboard.up('Control');
        await app.hover([6, 0, 1]);
        if (hold.includes('unseen')) await page.keyboard.down('Control');
        await app.click([6, 0, 0]);
        await page.keyboard.up('Control');
        expect(await groups(app)).toBe(2);
    });

// In each, the key goes down for something else than a copy, so the tool moves as it did before.
for (const { what, act } of [
    { what: 'the window is left with Ctrl down', act: (page) => page.evaluate(() => dispatchEvent(new Event('blur'))) },
    {
        what: 'Ctrl+S saves a file',
        act: async (page, app) => expect(await app.download(() => page.keyboard.press('s')), 'the file').not.toBeNull(),
    },
])
    test(`a move stays a move when ${what}, and copies when Ctrl was tapped before`, async ({ app, page }) => {
        await groupedBox(app);
        await app.click([6, 0, 3]);
        await app.hover([6, 0, 1]);
        const during = async () => {
            await page.keyboard.down('Control');
            await act(page, app);
            await page.keyboard.up('Control');
            return app.status();
        };
        expect(await during()).toBe('Move.');
        await app.press('Control');
        expect(await during()).toBe('Copy.');
        await app.press('Control');
        await app.click([6, 0, 0]);
        expect(await groups(app)).toBe(1);
    });

// ── Keys that are held ──

test('a held arrow key locks the axis, and does not unlock it again', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('l');
    for (const times of [2, 3]) {
        for (let i = 0; i < times; i++) await page.keyboard.down('ArrowUp');
        await page.keyboard.up('ArrowUp');
        expect(await app.status()).toBe('Locked to the blue axis. Down arrow clears it.');
        await app.press('ArrowUp');
        expect(await app.status(), 'the next press unlocks it').toBe('Axis lock off.');
    }
});

/** Holds a key until it has repeated three times. */
async function hold(app, key) {
    for (let i = 0; i < 4; i++) await app.page.keyboard.down(key);
    await app.page.keyboard.up(key);
    await app.drawn();
}

test('a held Escape ends the line, and not the selection too', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'l');
    await app.click([0, 0, 3]);
    await hold(app, 'Escape');
    const { tool, selection } = await app.session();
    expect([tool, selection.faces.length]).toEqual(['line', 6]);
});

test('G with nothing selected says so, and the push in progress goes on', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('p');
    await app.click([3, 2, 3]);
    const picture = async () => app.screen(await page.locator('#view').boundingBox()),
        before = await picture();
    await app.nudge(0, -60);
    const pushed = await picture();
    expect(pushed.equals(before), 'the push is shown').toBe(false);
    await app.press('g');
    expect((await app.session()).status).toEqual({ text: 'Select faces or edges to group first.', error: true });
    expect((await picture()).equals(pushed), 'and is shown still').toBe(true);
    await app.type(`1'`);
    expect((await app.model()).volume).toBeCloseTo(96, 6);
});

test('a held G makes one group, and a held Ctrl+S saves one file', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    const { undo } = await app.session();
    await app.press('Control+a');
    await hold(app, 'g');
    expect(await app.session()).toMatchObject({ undo: undo + 1, status: { error: false } });
    const files = await page.evaluateHandle(() => {
        const list = [];
        HTMLAnchorElement.prototype.click = function () {
            list.push(this.download);
        };
        return list;
    });
    await page.keyboard.down('Control');
    await hold(app, 's');
    await page.keyboard.up('Control');
    expect(await files.jsonValue()).toEqual(['model.plumbline.json']);
});

// ── Delete, Backspace and stray digits ──

for (const name of ['delete-after-digits', 'one-backspace-too-many'])
    test(`${name}: the selected face stays, until Enter ends the typing`, async ({ app, page }) => {
        await openForReplay(app);
        await app.box(6, 4, 3);
        const before = await kept(app);
        await replay(app, name);
        const { selection, ...rest } = await kept(app);
        expect(rest).toMatchObject({ contents: before.contents, undo: before.undo });
        expect(selection.faces, 'the click selected it').toHaveLength(1);
        expect(await app.status()).toBe('Press Enter, then Delete, to erase the selection.');
        await page.keyboard.press('Enter');
        await app.press('Delete');
        expect((await app.model()).faces, 'now Delete erases it').toBe(5);
    });

test('Delete and Backspace take back what is typed, and nothing else once the box is empty', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.click([3, 2, 3]);
    await app.press('l');
    await app.click([0, 0, 3]);
    await app.hover([6, 0, 3]);
    const before = await kept(app);
    await app.press('1', '2');
    await expect(box(page)).toHaveText('12');
    await app.press('Delete');
    await expect(box(page)).toHaveText('1');
    await app.press('Backspace', 'Backspace', 'Delete');
    await expect(box(page), 'empty, and still the place where the keys go').toHaveClass('typing');
    await expect(box(page)).toHaveText('');
    expect(await kept(app)).toEqual(before);
    await app.type(`2'`);
    expect((await app.model()).edges, 'the next value draws').toBe(13);
});

test('a click ends a value that was emptied again, so Delete erases what is then selected', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('4', 'Backspace');
    await app.click([3, 2, 3]);
    await app.press('Delete');
    expect((await app.model()).faces).toBe(5);
});

test('turning the view does not end a value, so Delete still spares the selection', { tag: '@touch' }, async ({
    app,
    page,
}) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    await app.click([3, 2, 3]);
    const before = await kept(app);
    const turns = {
        orbit: () => app.drag([3, 2, 3], { dx: 30, dy: 10 }, { button: 'right' }),
        pan: () => app.drag([3, 2, 3], { dx: 30, dy: 10 }, { button: 'middle', hold: 'Shift' }),
        zoom: () => app.wheel([3, 2, 3], -120),
        fingers: () => replay(app, 'two-fingers-turn-the-view'),
    };
    for (const [name, turn] of Object.entries(turns)) {
        await app.press('1', '2', 'Backspace');
        await turn();
        await app.press('Delete', 'Backspace');
        expect(await kept(app), name).toEqual(before);
        await expect(box(page), name).toHaveClass('typing');
        await app.press('Escape');
        await expect(box(page), `${name}: Escape ends it`).not.toHaveClass('typing');
    }
});

test('a click that ends the step, or an undo, leaves no value that swallows the next key', async ({ app, page }) => {
    await app.open();
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.press('8');
    await app.click([4, 3, 0]);
    await expect(box(page), 'the click ended the value too').toHaveText('');
    expect((await app.model()).faces).toBe(1);
    await app.press('Space');
    expect((await app.session()).tool).toBe('select');
    await app.press('r');
    await app.click([1, 1, 0]);
    await app.press('8', 'Control+z', 'Space');
    expect((await app.session()).tool, 'after the undo, Rectangle takes no value').toBe('select');
});

test('a word after a number is refused whole at Enter: no letter of it chooses a tool', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'q');
    await app.click([3, 2, 3]);
    await app.click([5, 2, 3]);
    await app.hover([3.5, 3.5, 3]);
    const before = await kept(app);
    const angle = 'cannot be read as an angle in degrees. Type, for example, 22.5.',
        length = `cannot be read as a length. Type, for example, 8'x10'.`;
    for (const [tool, text, why] of [
        ['rotate', '45deg', angle],
        ['rotate', '45 deg', angle],
        ['rotate', '90 degrees', angle],
        ['rect', '4 foots', length],
        ['rect', '10 inchs', length],
        ['rect', '2 meters', length],
    ]) {
        if (tool === 'rect' && (await app.session()).tool !== 'rect') {
            await app.press('r');
            await app.click([1, 1, 3]);
            await app.hover([4, 3, 3]);
        }
        await page.keyboard.type(text);
        await expect(box(page)).toHaveText(text);
        await app.press('Enter');
        expect(await app.status()).toBe(`“${text}” ${why}`);
        expect((await app.session()).tool, text).toBe(tool);
        expect(await kept(app), text).toEqual(before);
        await expect(box(page), 'it stays, and is marked').toHaveClass('typing refused');
        await expect(box(page)).toHaveText(text);
        await app.press('Escape');
        await expect(box(page), 'Escape takes it away').not.toHaveClass(/typing|refused/);
        expect((await app.session()).tool, 'and nothing else').toBe(tool);
    }
});

test('a stray digit: the next letter chooses its tool, and no text is left', async ({ app, page }) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    const before = await kept(app);
    await replay(app, 'digit-then-tool-key');
    await expect(box(page), 'Select takes no value').toHaveText('');
    expect((await app.session()).tool).toBe('push');
    await app.press('l');
    await app.click([0, 0, 3]);
    await app.hover([6, 0, 3]);
    await replay(app, 'digit-then-tool-key');
    await expect(box(page), 'Line took the 4, and P is no part of a length').toHaveText('');
    expect((await app.session()).tool).toBe('push');
    expect(await kept(app)).toEqual(before);
});

test('a digit starts a value only at a step that takes one, and choosing a tool clears the box', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    const typed = async () => {
        await app.press('4');
        const text = await box(page).textContent();
        await app.press('Escape');
        return text;
    };
    const taken = {};
    for (const [key, ...points] of [
        ...[['Space'], ['e'], ['b'], ['t', [0, 0, 3]], ['w'], ['o'], ['h']],
        ...[
            ['l', [0, 0, 3]],
            ['r', [1, 1, 3]],
            ['c', [3, 2, 3]],
            ['a', [1, 1, 3]],
            ['p', [3, 2, 3]],
            ['f', [3, 2, 3]],
        ],
        ...[
            ['m', [6, 0, 3]],
            ['q', [3, 2, 3], [5, 2, 3]],
        ],
    ]) {
        await app.press(/** @type {string} */ (key));
        const idle = await typed();
        for (const p of points) await app.click(p);
        await app.nudge(9, 9);
        taken[/** @type {string} */ (key)] = [idle, (await typed()).slice(0, 1)];
        await app.press('Escape');
    }
    const never = ['', ''],
        later = ['', '4'];
    expect(taken).toEqual({
        ...{ Space: never, e: never, b: never, w: never, o: never, h: never },
        ...{ l: later, r: later, c: later, a: later, p: later, f: later, m: later, q: later },
        t: never,
    });
    await app.press('Control+a', 's');
    expect(await typed(), 'Scale, before a grip is taken').toBe('');
    await app.click([6, 0, 3]);
    await app.press('4');
    await expect(box(page), 'and after').toHaveText('4');
    await page.click('[data-tool="rect"]');
    await expect(box(page)).toHaveText('');
});

/** Presses a key that the keyboard of this computer may not have, such as the curly quote of another layout. */
const pressAny = (page, key, held = {}) =>
    page.evaluate(
        (init) => {
            document.activeElement.dispatchEvent(
                new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
            );
        },
        { key, ...held },
    );

test('separators, typographic marks and unit letters reach the box in every tool that takes a value', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    const marks = [',', ';', '+', '−', '–', '’', '”', '′', '″', '½', 'x', '×'];
    for (const [key, ...points] of /** @type {[string, ...number[][]][]} */ ([
        ['l', [0, 0, 3]],
        ['r', [1, 1, 3]],
        ['c', [3, 2, 3]],
        ['a', [1, 1, 3]],
        ['p', [3, 2, 3]],
        ['f', [3, 2, 3]],
        ['m', [6, 0, 3]],
        ['q', [3, 2, 3], [5, 2, 3]],
        ['s', [6, 0, 3]],
    ])) {
        await app.press('Control+a', key);
        for (const p of points) await app.click(p);
        await app.nudge(9, 9);
        const { tool } = await app.session(),
            begun = [];
        for (const mark of marks) {
            await pressAny(page, mark);
            await pressAny(page, mark);
            begun.push(await box(page).textContent());
            await app.press('Escape');
        }
        expect(begun, `${tool}: as the first character and after it`).toEqual(marks.map((mark) => mark + mark));
        expect((await app.session()).tool).toBe(tool);
        if (key !== 'q' && key !== 's') {
            for (const k of ['½', 'm']) await pressAny(page, k);
            await expect(box(page), `${tool}: the m after ½ is a unit`).toHaveText('½m');
            await app.press('Escape');
        }
        await app.press('Escape');
    }
});

test('a mark that Option types on a Mac does not turn copying on, and leaves it on after a tap', async ({
    app,
    page,
}) => {
    await groupedBox(app);
    for (const taps of [0, 1]) {
        await app.click([6, 0, 3]);
        await app.hover([6, 0, 1]);
        for (let i = 0; i < taps; i++) await app.press('Alt');
        await page.keyboard.type('5');
        await page.keyboard.down('Alt');
        await pressAny(page, '’', { altKey: true });
        await page.keyboard.up('Alt');
        await expect(box(page)).toHaveText('5’');
        await app.press('Enter');
        expect(await groups(app), `after ${taps} taps of Option`).toBe(1 + taps);
        await app.press('Control+z', 'Control+a');
    }
});

test('the reason of a refusal stays while the pointer moves, and goes when the text is corrected', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    const why = `“12-6” cannot be read as a length. Type, for example, 12'-6".`;
    for (const key of ['p', 'f', 'm']) {
        await app.press(key);
        await app.click([3, 2, 3]);
        await app.nudge(9, 9);
        await app.type('12-6');
        await app.nudge(5, 5);
        expect((await app.session()).status, key).toEqual({ text: why, error: true });
        await expect(box(page)).toHaveClass('typing refused');
        await app.press('Backspace');
        await app.nudge(5, 5);
        expect(await app.status(), `${key}: the text is another`).toBe('');
        await app.press('Escape', 'Escape');
    }
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.type('12-6');
    await app.press('f');
    await app.click([3, 2, 3]);
    await app.type('12-6');
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.nudge(9, 9);
    expect(await app.status(), 'another tool has nothing that was refused').toBe('');
});

test('undo and redo take a refused text away, so the next size is read alone', async ({ app, page }) => {
    await app.open();
    await app.press('l');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([2, 0, 0]);
    await app.type(`3'`);
    for (const key of ['Control+z', 'Control+y']) {
        await app.press('l');
        await app.click([0, 2, 0]);
        await app.hover([2, 2, 0]);
        await app.type('12-6');
        await expect(box(page)).toHaveClass('typing refused');
        await app.press(key);
        await expect(box(page), key).not.toHaveClass(/typing|refused/);
    }
});

test('a decimal comma is read in Rotate and in Scale', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g', 's');
    await app.click([4, 0, 4]);
    await app.type('1,5');
    expect((await app.model()).groups[0].volume).toBeCloseTo(216, 4);
    await app.press('Control+z', 'Control+a', 'q');
    await app.click([2, 2, 4]);
    await app.click([3.5, 2, 4]);
    await app.hover([3, 3, 4]);
    await app.type('22,5');
    expect((await app.model()).groups[0].matrix[0], 'the cosine of 22.5°').toBeCloseTo(Math.cos(Math.PI / 8), 9);
});

// ── Menus ──

test('a menu closed without a choice gives the keys back to the model', async ({ app, page }) => {
    await openForReplay(app);
    await app.box(6, 4, 3);
    const before = await kept(app),
        canvas = page.locator('#view canvas');
    for (const menu of ['#units', '#theme']) {
        await app.press('Space');
        await page.click(menu);
        await replay(app, 'menu-closed-then-tool-key');
        expect(await app.session(), menu).toMatchObject({ tool: 'move', units: 'ftin' });
        await expect(canvas).toBeFocused();
        await page.click(menu);
        await page.click(menu);
        await expect(canvas, 'closed with a second click').toBeFocused();
    }
    expect(await kept(app)).toEqual(before);
});

test('a menu reached with Tab keeps the focus, opened or not', async ({ app, page }) => {
    await app.open();
    await page.focus('[data-cmd="fit"]');
    await page.keyboard.press('Tab');
    await expect(page.locator('#units')).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    await app.drawn();
    await expect(page.locator('#units')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#theme')).toBeFocused();
});
