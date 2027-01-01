// The notice bar (D001): the state of saving is always in sight, each of its buttons keeps the work it touches, and leaving asks first.
import { expect, test } from './app.mjs';
import { asks, fill, free, kept, KEY, line, openFile, storageOff, storeBox, storedText, warning } from './stored.mjs';

const MANY = Array.from({ length: 40 }, (_, i) => [i, 6 + (i % 2), 0]);
const unreadable = (app) =>
    app.page.evaluate((key) => localStorage.setItem(key, localStorage.getItem(key).slice(0, -9)), KEY);
/** Another tab at the plain address, in which a line was drawn and stored. */
async function overtakenBy(app) {
    const other = await app.another();
    await other.open('');
    await line(other, 9);
    await other.idle();
    await expect.poll(async () => (await app.session()).save, 'the first tab notices it').toBe('paused');
    return other;
}
/** A tab that saves nothing by itself, beside a stored box, for each of the three states that the user can end with "Keep". */
const NOT_ATTACHED = {
    detached: {
        keep: 'Keep this model here',
        async open(app) {
            await storeBox(app);
            await app.open('?empty');
        },
    },
    paused: {
        keep: 'Keep this copy',
        async open(app) {
            await storeBox(app);
            await overtakenBy(app);
        },
    },
    unreadable: {
        keep: 'Start a new model',
        async open(app) {
            await storeBox(app);
            await unreadable(app);
            await app.open('');
        },
    },
};

test('a failed write shows a lasting warning with a Save button, in a window 600 pixels wide too', async ({ app }) => {
    await storeBox(app);
    await app.page.setViewportSize({ width: 600, height: 700 });
    await fill(app);
    const notice = app.page.locator('#notices .notice'),
        save = notice.getByRole('button', { name: 'Save a file' });
    for (const y of [6, 8]) {
        await line(app, y);
        await app.idle();
        for (const part of [notice, save]) await expect(part, 'after each change').toBeInViewport({ ratio: 1 });
        expect(await warning(app)).toBe(
            'This tab is not saved automatically: the browser’s storage is full. [Save a file]',
        );
    }
    const file = await app.download(() => app.choose('Save a file'));
    expect(file?.name).toBe('model.plumbline.json');
    expect(JSON.parse(file.bytes).root.mesh.mesh.edges, 'the file holds the last change').toEqual(
        (await app.contents()).root.mesh.mesh.edges,
    );
    await expect(notice, 'the next change will not be stored either').toBeInViewport({ ratio: 1 });
});

for (const [width, then] of [
    [600, 1360],
    [1360, 600],
])
    test(`a refused edit can be read whole in a window ${width} pixels wide, and after it is made ${then}, and the view keeps its size`, async ({
        app,
        page,
    }) => {
        await page.setViewportSize({ width, height: 700 });
        await app.open();
        await app.rectangle(4, 4);
        const height = async () => Math.round((await page.locator('#view canvas').boundingBox()).height),
            before = await height();
        await app.press('f');
        await app.click([2, 2, 0]);
        await app.hover([1, 2, 0]);
        await app.type('5m');
        const { text, error } = (await app.session()).status,
            status = page.locator('#status');
        expect([error, text.length > 60], text).toEqual([true, true]);
        const whole = () => status.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight);
        await expect(status).toBeInViewport({ ratio: 1 });
        expect(await whole(), 'nothing of it is cut').toBe(true);
        expect(await height()).toBe(before);
        await page.setViewportSize({ width: then, height: 700 });
        await expect.poll(whole, 'nor is it in the other window').toBe(true);
        await expect(status).toBeInViewport({ ratio: 1 });
    });

test('the notices leave what is beside them to the model, and stand clear of the bar of an edited group', async ({
    app,
    page,
}) => {
    await app.open('?sample');
    for (const width of [1360, 600]) {
        await page.setViewportSize({ width, height: 700 });
        await page.locator('#outline button').first().dispatchEvent('dblclick'); // the list of groups is hidden in a narrow window
        const [group, notice] = await Promise.all(
            ['#ctxbar', '#notices .notice'].map((s) => page.locator(s).boundingBox()),
        );
        expect(notice.x >= group.x + group.width || notice.y >= group.y + group.height, 'they do not overlap').toBe(
            true,
        );
        for (const { x, y } of [
            { x: group.x + group.width + 3, y: group.y + 3 },
            { x: notice.x + 20, y: notice.y + notice.height + 3 },
        ])
            expect(
                await page.evaluate(([x, y]) => document.elementFromPoint(x, y).tagName, [x, y]),
                `the pointer at ${x}, ${y}`,
            ).toBe('CANVAS');
    }
});

test('the buttons of a notice work with Tab, Enter and Space', async ({ app, page }) => {
    await storeBox(app);
    await app.open('?empty');
    await line(app);
    await page.locator('#view canvas').focus();
    await app.press('Tab');
    await expect(page.getByRole('button', { name: 'Save a file' })).toBeFocused();
    await line(app, 8);
    await expect(
        page.getByRole('button', { name: 'Save a file' }),
        'a change of the model leaves the focus',
    ).toBeFocused();
    expect((await app.download(() => app.press('Enter')))?.name).toBe('model.plumbline.json');
    await expect(page.getByRole('button', { name: 'Save a file' }), 'the button keeps the focus').toBeFocused();
    await app.press('Tab');
    await expect(page.getByRole('button', { name: 'Keep this model here' })).toBeFocused();
    await app.press('Space');
    expect((await kept(app)).stored).toEqual(await app.contents());
    await expect(page.locator('#view canvas'), 'the notice is gone, and the keys go to the model').toBeFocused();
});

test('after a visit the bar gives the age of the restored model, until it is closed or the model is saved again', async ({
    app,
    page,
}) => {
    await storeBox(app);
    for (const [savedAt, text] of [
        [Date.now() - 3 * 3_600_000 - 60_000, 'Restored your last model, saved 3 hours ago. [Close]'],
        [Date.now() - 90_000, 'Restored your last model, saved 1 minute ago. [Close]'],
        [NaN, 'Restored your last model. [Close]'],
    ]) {
        await page.evaluate(
            ([key, savedAt]) =>
                localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), savedAt })),
            [`${KEY}.meta`, savedAt && new Date(savedAt).toISOString()],
        );
        await app.open('');
        expect(await app.notices()).toEqual([text]);
    }
    await app.choose('Close');
    expect(await app.notices()).toEqual([]);
    await app.open('');
    await line(app);
    await app.idle();
    expect(await app.notices(), 'the age is no longer true').toEqual([]);
});

test('the age of the restored model grows while the tab is open', async ({ app, page }) => {
    await storeBox(app);
    await page.clock.install();
    await app.open('');
    expect(await app.notices()).toEqual(['Restored your last model, saved less than a minute ago. [Close]']);
    await page.clock.fastForward('03:00:00');
    expect(await app.notices()).toEqual(['Restored your last model, saved 3 hours ago. [Close]']);
});

test('“Restore the previous model” changes the two kept models over, undo and redo change them back, and storage holds both all the time', async ({
    app,
}) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    const drawing = await app.contents();
    await app.reload();
    expect(await app.notices()).toEqual([
        'Restored your last model, saved less than a minute ago. [Restore the previous model] [Close]',
    ]);
    await app.choose('Restore the previous model');
    expect([await app.contents(), await app.notices()]).toEqual([box, []]);
    await app.idle();
    expect(await kept(app)).toMatchObject({
        stored: box,
        previous: drawing,
        meta: { previous: { replacedBy: 'restore' } },
    });
    await app.press('Control+z');
    await app.idle();
    expect(await app.contents()).toEqual(drawing);
    expect(await kept(app)).toMatchObject({ stored: drawing, previous: box });
    await app.press('Control+y');
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: box, previous: drawing });
});

test('when the previous model cannot be written back, both models stay in storage as they were', async ({
    app,
    page,
}) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    const drawing = await app.contents();
    await app.reload();
    await page.evaluate((key) => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            if (k === key) throw new DOMException('No room.', 'QuotaExceededError');
            set.call(this, k, v);
        };
    }, KEY);
    await app.choose('Restore the previous model');
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: drawing, previous: box });
    expect(await warning(app)).toMatch(
        /storage is full\. \[Save a file\] \[Replace the stored model, keeping no copy\]$/,
    );
});

test('a stored model that cannot be opened is offered as a file, and stays as the previous copy when a new model starts', async ({
    app,
}) => {
    await NOT_ATTACHED.unreadable.open(app);
    const text = await storedText(app),
        file = await app.download(() => app.choose('Download it'));
    expect(file?.bytes.toString() === text, 'the file is the stored text').toBe(true);
    await app.choose('Start a new model');
    expect(await warning(app)).toBe('');
    await line(app);
    await app.reload();
    expect((await app.model()).edges, 'the new model is the stored one').toBe(1);

    await app.choose('Restore the previous model');
    expect(await app.notices()).toEqual([
        'The previous model was not opened: it is damaged. It was left as it is. [Download it] [Close]',
    ]);
    const again = await app.download(() => app.choose('Download it'));
    expect(again?.bytes.toString() === text, 'the previous copy is the old text').toBe(true);
    expect(
        [(await app.model()).edges, (await app.session()).save, (await app.session()).undo],
        'nothing changed',
    ).toEqual([1, 'saved', 0]);

    const drawing = await app.contents();
    await app.command('new');
    await app.idle();
    expect(await app.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), `${KEY}.previous`)).toEqual(drawing);
    expect(await app.notices()).toEqual([
        'The previous model was not opened: it is damaged. This browser no longer keeps it, so this is the last chance to download it. [Download it] [Close]',
    ]);
    const last = await app.download(() => app.choose('Download it'));
    expect(last?.bytes.toString() === text, 'the notice still holds the old text').toBe(true);
    await app.choose('Close');
    expect(await app.notices()).toEqual([]);
});

test('beside a stored model that cannot be opened, the previous one is offered before a new model takes its place', async ({
    app,
}) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    await unreadable(app);
    const text = await storedText(app);
    await app.open('');
    expect(await warning(app)).toMatch(/\. \[Download it\] \[Restore the previous model\] \[Start a new model\]$/);
    await app.choose('Restore the previous model');
    await app.idle();
    expect(await app.contents()).toEqual(box);
    expect((await storedText(app)) === text, 'nothing is written yet').toBe(true);
    expect(await warning(app)).toMatch(/\. \[Save a file\] \[Keep this model here\] \[Download it\]$/);
    await app.choose('Keep this model here');
    const [stored, previous] = await app.page.evaluate(
        (key) => [key, `${key}.previous`].map((k) => localStorage.getItem(k)),
        KEY,
    );
    expect(JSON.parse(stored), 'the two changed over').toEqual(box);
    expect(previous === text, 'and the unreadable text is kept').toBe(true);
});

test('what was drawn beside a stored model that cannot be opened is kept, and not called a new model', async ({
    app,
}) => {
    await NOT_ATTACHED.unreadable.open(app);
    await line(app);
    expect(await warning(app)).toMatch(/\. \[Save a file\] \[Keep this model here\] \[Download it\]$/);
    const drawing = await app.contents();
    await app.choose('Keep this model here');
    expect(await app.contents()).toEqual(drawing);
    await app.reload();
    expect(await app.contents(), 'the next visit opens it').toEqual(drawing);
});

for (const link of ['?sample', '?empty'])
    test(`“Keep this model here” ends the link ${link}: the tab is saved, the next visit opens its model, and the stored one is the previous copy`, async ({
        app,
    }) => {
        const box = await storeBox(app);
        await app.open(link);
        await line(app, 20);
        await app.choose('Keep this model here');
        expect(await kept(app)).toMatchObject({
            stored: await app.contents(),
            previous: box,
            meta: { previous: { replacedBy: 'keep' } },
        });
        expect(await warning(app)).toBe('');
        await line(app, 22);
        const mine = await app.contents();
        await app.reload(); // it refuses the address of a link
        expect(await app.contents()).toEqual(mine);
    });

for (const [state, { keep, open }] of Object.entries(NOT_ATTACHED))
    test(`in a tab that is ${state}, nothing changes without room for a copy, and the user can give the stored model up`, async ({
        app,
    }) => {
        await open(app);
        if (state !== 'unreadable') await line(app, 12);
        const text = await storedText(app),
            before = await app.contents();
        await fill(app);
        await app.choose(keep);
        expect(
            [
                (await storedText(app)) === text,
                await app.page.evaluate((key) => localStorage.getItem(`${key}.previous`), KEY),
            ],
            'nothing was written',
        ).toEqual([true, null]);
        expect(await warning(app)).toMatch(
            /there is no room in this browser to keep a copy of the stored model as well, so nothing was changed\./,
        );
        expect(await warning(app), 'there may be room later').toContain(
            `[${keep}] [Replace the stored model, keeping no copy]`,
        );
        await app.page.evaluate(() => localStorage.removeItem('filler0')); // the model of this tab may be larger than the stored one
        await app.choose('Replace the stored model, keeping no copy');
        expect(await kept(app)).toMatchObject({ stored: before, previous: null });
        expect(await warning(app)).toBe('');
        await line(app, 14);
        await app.idle();
        expect((await kept(app)).stored, 'the tab is saved from now on').toEqual(await app.contents());
    });

test('a “Keep” that found no room keeps both models once there is some', async ({ app }) => {
    const box = await storeBox(app);
    await app.open('?empty');
    await line(app, 12);
    await fill(app);
    await app.choose('Keep this model here');
    expect((await app.session()).save).toBe('detached');
    await free(app);
    await app.choose('Keep this model here');
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: box });
    expect(await warning(app)).toBe('');
});

test('“Keep this copy” of the very model that is stored keeps the previous copy, which is another one', async ({
    app,
}) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    const drawing = await app.contents(),
        other = await overtakenBy(app);
    await other.command('undo');
    await other.idle();
    expect((await kept(app)).stored, 'the other tab went back to the same model').toEqual(drawing);
    await app.choose('Keep this copy');
    expect(await kept(app)).toMatchObject({ stored: drawing, previous: box });
    expect(await warning(app)).toBe('');
    await app.command('new');
    await app.idle();
    expect((await kept(app)).previous, 'it is saved as any other from now on').toEqual(drawing);
});

test('the second click of a double-click presses no button that the first one put there', async ({ app, page }) => {
    await app.open('?empty');
    await app.lines([MANY]);
    const large = await app.contents(),
        box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    await fill(app);
    await openFile(app, large); // in one step: a model that grows would find room at first, if it is drawn slowly
    await app.idle();
    await page.setViewportSize({ width: 560, height: 700 }); // the new button comes under the pointer here
    const { x, y } = await page
        .getByRole('button', { name: 'Replace the stored model, keeping no copy' })
        .boundingBox();
    await page.mouse.move(x + 20, y + 5);
    for (const clickCount of [1, 2]) {
        await page.mouse.down({ clickCount });
        await page.mouse.up({ clickCount });
        await app.drawn();
        expect(await warning(app), 'the model finds no room even so').toMatch(
            /\[Save a file\] \[Remove the previous copy\]$/,
        );
    }
    const at = await page.getByRole('button', { name: 'Remove the previous copy' }).boundingBox();
    expect(
        [x + 20 > at.x, x + 20 < at.x + at.width, y + 5 > at.y, y + 5 < at.y + at.height],
        'it is under the pointer',
    ).toEqual([true, true, true, true]);
    expect((await kept(app)).previous, 'the previous copy is not given up').toEqual(box);
});

test('a click that waits behind an edit does nothing when its button is no longer offered', async ({ app, page }) => {
    await storeBox(app);
    await overtakenBy(app);
    // in one turn of the page: another tab's removal is known before the click on “Keep this copy” has its turn
    await page.evaluate(() => {
        /** @type {HTMLElement} */ (document.querySelector('#notices button:nth-child(2)')).click();
        localStorage.clear();
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    await app.idle();
    expect(await storedText(app), 'the model is not written back unasked').toBe(null);
    expect(await warning(app)).toMatch(/was removed from this browser\. \[Save a file\] \[Keep this model here\]$/);
});

test('“Load the other” opens the model of the other tab and writes nothing, and undo never puts the older model over it', async ({
    app,
}) => {
    await storeBox(app);
    const other = await overtakenBy(app);
    await line(app, 12);
    const mine = await app.contents(),
        theirs = await other.contents(),
        text = await storedText(app);
    await app.choose('Load the other');
    await app.idle();
    expect([await app.contents(), await warning(app)]).toEqual([theirs, '']);
    await app.press('Control+z');
    await app.idle();
    expect([await app.contents(), (await app.session()).save], 'this tab’s work is back, and not saved').toEqual([
        mine,
        'paused',
    ]);
    await app.press('Control+y');
    await app.idle();
    expect([await app.contents(), (await app.session()).save]).toEqual([theirs, 'saved']);
    expect((await storedText(app)) === text, 'not one write').toBe(true);
    expect((await other.session()).save, 'so the other tab is still saved').toBe('saved');
    await line(app, 14);
    await app.idle();
    expect((await kept(app)).stored, 'a change is saved again').toEqual(await app.contents());
    await app.press('Control+z');
    await app.idle();
    await app.press('Control+z', 'Control+z');
    await app.idle();
    expect([(await kept(app)).stored, (await app.session()).save], 'undone past the opening').toEqual([
        theirs,
        'paused',
    ]);
});

test('redo of “Load the other” does not take the tab for saved when the other tab has saved again since', async ({
    app,
}) => {
    await storeBox(app);
    const other = await overtakenBy(app),
        theirs = await other.contents();
    await app.choose('Load the other');
    await app.press('Control+z');
    await line(other, 12);
    await other.idle();
    const text = await storedText(app);
    await app.press('Control+y');
    expect([await app.contents(), (await app.session()).save]).toEqual([theirs, 'paused']);
    expect(await warning(app)).toMatch(/another tab has changed the stored model\. .* \[Load the other\]$/);
    await line(app, 14);
    await app.idle();
    expect((await storedText(app)) === text, 'the newer model of the other tab stays').toBe(true);
});

test('“Keep this copy” never makes an empty model of the other tab the previous copy', async ({ app }) => {
    const box = await storeBox(app),
        other = await app.another();
    await other.open('');
    await other.command('new');
    await other.idle();
    await expect.poll(async () => (await app.session()).save).toBe('paused');
    await line(app);
    await app.choose('Keep this copy');
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: box });
});

test('a model that finds no room even in place of the others is saved as soon as there is some', async ({ app }) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    const { stored, previous } = await kept(app);
    await app.open('?sample');
    await fill(app);
    await app.choose('Keep this model here');
    expect([(await kept(app)).stored, previous, (await kept(app)).previous], 'both are as they were').toEqual([
        stored,
        box,
        box,
    ]);
    await app.choose('Replace the stored model, keeping no copy');
    expect(await warning(app), 'the stored model is given up, and the previous copy is not').toMatch(
        /storage is full\. \[Save a file\] \[Remove the previous copy\]$/,
    );
    await app.choose('Remove the previous copy');
    expect(await warning(app)).toMatch(/storage is full\. \[Save a file\]$/);
    await free(app);
    await line(app, 20);
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: null });
    expect(await warning(app)).toBe('');
});

for (const choice of ['Keep this copy', 'Load the other'])
    test(`“${choice}” ends the wait for a model that never fitted: the tab saves again`, async ({ app }) => {
        await storeBox(app);
        await fill(app, (await storedText(app)).length + 1000);
        await app.lines([MANY]);
        await app.command('new'); // the change did not fit, so nothing later may be written
        await line(app);
        await app.idle();
        expect((await app.session()).save).toBe('failed');
        await free(app);
        const other = await overtakenBy(app),
            theirs = await other.contents();
        await app.choose(choice);
        await line(app, 14);
        await app.idle();
        const now = await kept(app);
        expect(now.stored).toEqual(await app.contents());
        if (choice === 'Keep this copy') {
            expect(now.previous).toEqual(theirs);
            await expect
                .poll(async () => (await other.session()).save, 'now the other tab is not saved')
                .toBe('paused');
        }
    });

test('a model that another tab stored and that cannot be opened here is said to be so, and nothing changes', async ({
    app,
}) => {
    const box = await storeBox(app),
        other = await overtakenBy(app);
    await unreadable(other);
    const text = await storedText(app);
    await app.choose('Load the other');
    expect(await warning(app)).toMatch(
        /could not be opened, and was left as it is\. \[Save a file\] \[Keep this model here\] \[Download it\]$/,
    );
    await line(app);
    await app.idle();
    expect((await storedText(app)) === text).toBe(true);
    await app.command('undo');
    expect(await app.contents()).toEqual(box);
});

test('a tab beside a stored model that cannot be opened notices that another tab stored one that can', async ({
    app,
}) => {
    await NOT_ATTACHED.unreadable.open(app);
    const other = await app.another();
    await other.open('');
    await other.choose('Start a new model');
    await line(other);
    await other.idle();
    await expect
        .poll(() => warning(app))
        .toMatch(/another tab has changed the stored model\. \[Save a file\] \[Keep this copy\] \[Load the other\]$/);
    await app.choose('Load the other');
    expect([await app.contents(), await warning(app)]).toEqual([await other.contents(), '']);
});

for (const [who, clear] of /** @type {[string, (app: any) => Promise<void>][]} */ ([
    [
        'another tab',
        async (app) => {
            const other = await app.another();
            await other.open('');
            await other.page.evaluate(() => localStorage.clear());
        },
    ],
    [
        'the user',
        async (app) => {
            await app.page.evaluate(() => localStorage.clear());
            await line(app, 12);
        },
    ],
]))
    test(`when ${who} removes the stored model, the tab says so and writes nothing until it is asked to`, async ({
        app,
    }) => {
        await storeBox(app);
        await clear(app);
        await expect
            .poll(() => warning(app))
            .toMatch(/: the stored model was removed from this browser\. \[Save a file\] \[Keep this model here\]$/);
        await line(app);
        await app.idle();
        expect(await storedText(app)).toBe(null);
        await app.choose('Keep this model here');
        await line(app, 14);
        await app.idle();
        expect([(await kept(app)).stored, await warning(app)]).toEqual([await app.contents(), '']);
    });

test('“Remove the previous copy” makes room, and the model is saved', async ({ app }) => {
    await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    await fill(app);
    await line(app, 8);
    await app.idle();
    expect(await warning(app)).toMatch(/storage is full\. \[Save a file\] \[Remove the previous copy\]$/);
    await app.choose('Remove the previous copy');
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: null, meta: { previous: null } });
    expect(await warning(app)).toBe('');
});

test('“Replace the stored model, keeping no copy” saves a new model without room for both, and undo still leads back', async ({
    app,
}) => {
    const box = await storeBox(app);
    await fill(app);
    await app.command('new');
    await app.idle();
    expect(await warning(app)).toMatch(
        /storage is full\. \[Save a file\] \[Replace the stored model, keeping no copy\]$/,
    );
    await app.choose('Replace the stored model, keeping no copy');
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: null });
    expect(await warning(app)).toBe('');
    await app.command('undo');
    await app.idle();
    expect([(await kept(app)).stored, await warning(app)]).toEqual([box, '']);
});

const TABS = {
    'opened by a link to the sample': (tab) => tab.open('?sample'),
    'opened by a link to an empty model': (tab) => tab.open('?empty'),
    'overtaken by another tab': async (tab, app) => {
        await tab.open('');
        await line(app, (await app.model()).edges); // elsewhere each time: a line that is there already changes nothing
        await app.idle();
        await expect.poll(async () => (await tab.session()).save).toBe('paused');
    },
    'with a stored model that cannot be opened': async (tab, app) => {
        await unreadable(app);
        await tab.open('');
    },
    'without storage': async (tab) => {
        await tab.page.addInitScript(storageOff);
        await tab.open('');
    },
};
for (const [what, open] of Object.entries(TABS))
    test(`leaving a tab ${what} asks only when it holds work that is saved nowhere`, async ({ app }) => {
        await storeBox(app);
        const [untouched, changed] = [await app.another(), await app.another()];
        await open(untouched, app);
        await untouched.page.selectOption('#units', 'm');
        await untouched.command('new');
        expect(await asks(untouched), 'nothing was drawn').toBe(false);
        await open(changed, app);
        await line(changed, 20);
        expect(await asks(changed), 'with a line drawn').toBe(true);
        await changed.command('save');
        expect(await asks(changed), 'saved as a file').toBe(false);
    });

for (const [what, replace] of /** @type {[string, (tab: any, file: any) => Promise<void>][]} */ ([
    ['New', (tab) => tab.command('new')],
    ['Open', (tab, file) => openFile(tab, file)],
]))
    test(`leaving asks about a model that ${what} replaced and that is saved nowhere, also when the model after it was saved as a file`, async ({
        app,
    }) => {
        await app.open('?empty');
        const tab = await app.another();
        await tab.open('?empty');
        const file = await tab.contents();
        await line(tab);
        const drawing = await tab.contents();
        await replace(tab, file);
        await tab.command('save');
        expect(await asks(tab), 'undo leads back to the line').toBe(true);
        await tab.command('undo');
        expect(await tab.contents()).toEqual(drawing);
        expect(await asks(tab), 'the line is in the document').toBe(true);
        await tab.command('save');
        expect(await asks(tab), 'both models are in files').toBe(false);
    });

test('leaving asks when the stored model was removed and this tab alone holds what was drawn in it', async ({
    app,
}) => {
    await storeBox(app);
    const [untouched, changed] = [await app.another(), await app.another()];
    await changed.open('');
    await line(changed);
    await changed.idle();
    await untouched.open('');
    await app.page.evaluate(() => localStorage.clear());
    for (const tab of [untouched, changed])
        await expect.poll(() => warning(tab)).toMatch(/the stored model was removed from this browser/);
    expect(await asks(untouched), 'nothing was drawn').toBe(false);
    expect(await asks(changed)).toBe(true);
    await changed.command('save');
    expect(await asks(changed), 'saved as a file').toBe(false);
});

for (const [times, asked, where] of /** @type {[number, boolean, string][]} */ ([
    [1, false, 'is the previous copy'],
    [2, true, 'is no longer kept'],
]))
    test(`leaving a tab whose model another tab replaced ${asked ? 'asks' : 'does not ask'} when that model ${where}`, async ({
        app,
    }) => {
        await storeBox(app);
        const tab = await app.another();
        await tab.open('');
        await line(tab);
        await tab.idle();
        await app.open('');
        for (let i = 0; i < times; i++) {
            await app.command('new');
            await line(app, 8);
            await app.idle();
        }
        await expect.poll(async () => (await tab.session()).save).toBe('paused');
        expect(await asks(tab)).toBe(asked);
    });

// Limitation: busy-tab-closes-without-asking
test('closing a tab with work that is saved nowhere asks, unless the page is busy for longer than Firefox or WebKit waits', async ({
    app,
    browserName,
}) => {
    await app.open('?empty');
    for (const { busy, closes } of [
        { busy: 500, closes: ['webkit'] },
        { busy: 2000, closes: ['webkit', 'firefox'] },
    ]) {
        const tab = await app.another();
        await tab.open('?empty');
        await line(tab);
        await tab.page.evaluate((ms) => {
            addEventListener('beforeunload', () => {
                for (const end = performance.now() + ms; performance.now() < end; );
            });
        }, busy);
        await tab.page.keyboard.press('t'); // without a key or a click, a browser never asks
        const answer = Promise.race([
            tab.page.waitForEvent('dialog').then((d) => d.dismiss().then(() => d.type())),
            tab.page.waitForEvent('close').then(() => 'closed'),
        ]);
        await tab.page.close({ runBeforeUnload: true });
        expect(await answer, `busy for ${busy} ms`).toBe(closes.includes(browserName) ? 'closed' : 'beforeunload');
    }
});

test('a direct edit that is refused is no work: leaving the empty model does not ask', async ({ app }) => {
    await app.open('?empty');
    const tab = await app.another();
    await tab.open('?empty');
    await tab.command('new');
    const far = [
        [0, 0, 0],
        [2e9, 0, 0],
    ];
    expect(await tab.run('line', { points: far }), 'farther than a file can hold').toMatchObject({ ok: false });
    expect(await asks(tab)).toBe(false);
});

test('leaving a tab that is saved never asks, and the last change is stored', async ({ app }) => {
    await storeBox(app);
    const tab = await app.another();
    await tab.open('');
    await line(tab, 20);
    const last = await tab.contents();
    expect(await asks(tab)).toBe(false);
    expect((await kept(app)).stored).toEqual(last);
});
