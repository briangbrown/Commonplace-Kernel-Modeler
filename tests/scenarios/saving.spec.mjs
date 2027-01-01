// The autosave rule (D001): the browser keeps one model, and no link, tab, New or Open may destroy it.
import { expect, FT, test } from './app.mjs';

const KEY = 'plumbline.autosave.v1';
const plain = (text) => text && JSON.parse(text);
const storedText = (app) => app.page.evaluate((key) => localStorage.getItem(key), KEY);
/** What the browser keeps: the stored model and the previous copy, as `app.contents()` gives a model, and the record about them. */
async function kept(app) {
    const [stored, previous, meta] = await app.page.evaluate(
        (key) => ['', '.previous', '.meta'].map((end) => localStorage.getItem(key + end)),
        KEY,
    );
    return { stored: plain(stored), previous: plain(previous), meta: JSON.parse(meta) };
}
/** What the status line says about saving: '' while this tab is saved. */
const warning = (app) => app.page.evaluate(() => document.querySelector('#unsaved')?.textContent ?? '');
/** Set-up: a box was drawn at the plain address, and stored. Answers with it. */
async function storeBox(app) {
    await app.open('');
    await app.command('new');
    await app.box(6, 4, 3);
    await app.idle();
    const box = await app.contents();
    expect((await kept(app)).stored, 'the box is stored').toEqual(box);
    expect(await warning(app), 'a tab that is saved says nothing').toBe('');
    return box;
}
const line = (app, y = 6) =>
    app.lines([
        [
            [0, y, 0],
            [5, y, 0],
        ],
    ]);
/** Opens a file that holds a model, and waits for the message that says so. */
async function openFile(app, contents) {
    await app.openFile({
        name: 'other.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(contents)),
    });
    await expect.poll(() => app.status()).toBe('Opened.');
}
/** Uses up the room that storage has left, except for `room` characters. */
const fill = (app, room = 0) =>
    app.page.evaluate((room) => {
        localStorage.setItem('spare', 'x'.repeat(room));
        for (let i = 0, s = 'x'.repeat(2 ** 22); s; i++)
            try {
                localStorage.setItem(`filler${i}`, s);
            } catch {
                s = s.slice(0, s.length >> 1);
            }
        localStorage.removeItem('spare');
    }, room);
const free = (app) =>
    app.page.evaluate(() => {
        for (const k of Object.keys(localStorage)) if (k.startsWith('filler')) localStorage.removeItem(k);
    });

for (const link of ['?sample', '?empty']) {
    test(`a link that ends in ${link} leaves the stored model alone, and the tab says that it is not saved`, async ({
        app,
    }) => {
        const box = await storeBox(app);
        await app.open(link);
        await line(app);
        await app.idle();
        const said = await warning(app);
        for (const width of [1360, 600]) {
            await app.page.setViewportSize({ width, height: 860 });
            await expect(app.page.locator('#unsaved'), `seen in a window ${width} pixels wide`).toBeInViewport({
                ratio: 1,
            });
        }
        await app.open('');
        expect(await app.contents(), 'back at the plain address').toEqual(box);
        expect(said).toMatch(/not saved automatically: it was opened from a link\. Use Save/);
    });
}

for (const [what, event] of [
    ['hiding the page', 'visibilitychange'],
    ['leaving the page', 'pagehide'],
    ['a page about to be left', 'beforeunload'],
]) {
    test(`${what} writes the last change at once`, async ({ app }) => {
        const box = await storeBox(app);
        // in one turn of the page after the edit, so that the timer has no part in it
        const [before, after] = await app.page.evaluate(
            async ([key, points, event]) => {
                await plumbline.run('line', { points });
                const before = localStorage.getItem(key);
                if (event === 'visibilitychange') {
                    Object.defineProperty(document, 'hidden', { get: () => true });
                    document.dispatchEvent(new Event(event));
                } else window.dispatchEvent(new Event(event));
                return [before, localStorage.getItem(key)];
            },
            [
                KEY,
                [
                    [0, 6 * FT, 0],
                    [5 * FT, 6 * FT, 0],
                ],
                event,
            ],
        );
        expect(plain(before), 'the line was not stored yet').toEqual(box);
        expect(plain(after)).toEqual(await app.contents());
        expect((await app.model()).edges, 'the box and the line').toBe(13);
    });
}

test('hiding and leaving write nothing when nothing changed', async ({ app }) => {
    await storeBox(app);
    const before = await storedText(app);
    await app.open('');
    await app.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await app.open('');
    expect((await storedText(app)) === before, 'two visits and a hidden page left the text as it was').toBe(true);
});

test('an untouched tab that is left last does not bring the older model back', async ({ app }) => {
    await storeBox(app);
    const other = await app.another();
    await other.open('');
    await line(other);
    await other.idle();
    const newest = await other.contents();
    await other.page.close();
    await app.open('');
    expect(await app.contents()).toEqual(newest);
});

test('an untouched tab says that it is not saved as soon as another tab has saved', async ({ app }) => {
    await storeBox(app);
    const other = await app.another();
    await other.open('');
    await line(other);
    await expect
        .poll(() => warning(app))
        .toMatch(/not saved automatically: another tab has changed the stored model\. Use Save/);
});

// Limitation: one-model-in-the-browser
test('when two tabs edit, the first to save keeps its work, and the other says that it is not saved', async ({
    app,
}) => {
    await storeBox(app);
    const other = await app.another();
    await other.open('');
    await line(other);
    await other.idle();
    const first = await other.contents();
    await line(app, 8);
    await app.idle();
    expect((await kept(app)).stored).toEqual(first);
    expect(await warning(app)).toMatch(/not saved automatically: another tab has changed the stored model\. Use Save/);
    expect([(await app.session()).save, (await other.session()).save]).toEqual(['paused', 'saved']);
});

test('a change that leaves the model as it was does not stop another tab from saving', async ({ app }) => {
    await storeBox(app);
    await app.press('b');
    await app.click([2, 0, 2]);
    await app.idle();
    const other = await app.another(),
        { undo } = await app.session();
    await other.open('');
    await app.click([3, 0, 2]); // the same face, in the color it has
    await app.idle();
    const { undo: after, save } = await app.session();
    expect([after, save], 'an edit, after which this tab is saved').toEqual([undo + 1, 'saved']);
    await line(other);
    await other.idle();
    expect(await warning(other)).toBe('');
    expect((await kept(other)).stored, 'the change in the other tab').toEqual(await other.contents());
});

test('a write by an earlier build, which stores the text alone, is noticed even at the same length', async ({
    app,
}) => {
    await storeBox(app);
    // no event tells a page of its own writes, so only the look before the next write can notice this one
    const theirs = await app.page.evaluate((key) => {
        const t = localStorage.getItem(key).replace('"ftin"', '"feet"');
        localStorage.setItem(key, t);
        return t;
    }, KEY);
    await line(app);
    await app.idle();
    expect((await storedText(app)) === theirs, 'their text is still there').toBe(true);
    expect(await warning(app)).toMatch(/another tab has changed the stored model/);
});

/** Draws a line, and at once presses New or opens a file, in one turn of the page: the line cannot have been written by then. */
const lineThenReplace = (app, file = null) =>
    app.page.evaluate(
        ([points, file]) => {
            plumbline.run('line', { points });
            if (file) return plumbline.open(file);
            /** @type {HTMLElement} */ (document.querySelector('[data-cmd="new"]')).click();
        },
        [
            [
                [0, 6 * FT, 0],
                [5 * FT, 6 * FT, 0],
            ],
            file,
        ],
    );

// Limitation: one-model-in-the-browser
test('New keeps the model it replaces as the previous copy, with the last change before it', async ({ app }) => {
    await storeBox(app);
    await lineThenReplace(app);
    await app.idle();
    const { stored, previous, meta } = await kept(app);
    expect(stored.root.mesh.mesh.vertices, 'the stored model is the new, empty one').toEqual([]);
    await app.command('undo');
    expect((await app.model()).edges, 'the box and the line').toBe(13);
    expect(previous).toEqual(await app.contents());
    expect(meta.previous).toEqual({ savedAt: expect.stringMatching(/^\d{4}-.*Z$/), replacedBy: 'new' });
});

test('Open keeps the model it replaces as the previous copy, in the units it had', async ({ app }) => {
    const box = await storeBox(app);
    await lineThenReplace(app, JSON.stringify({ ...box, units: 'm' }));
    await app.idle();
    const { stored, previous, meta } = await kept(app);
    expect([previous?.units, stored.units, meta?.previous.replacedBy]).toEqual(['ftin', 'm', 'open']);
    expect(await app.page.locator('#units').inputValue(), 'the units shown are those of the file').toBe('m');
    await app.command('undo');
    expect((await app.model()).edges, 'the box and the line').toBe(13);
    expect(previous.root).toEqual((await app.contents()).root);
});

test('a model that is opened again from its own file and changed is kept as the previous copy', async ({ app }) => {
    const box = await storeBox(app);
    await openFile(app, box);
    await app.idle();
    await line(app);
    await app.idle();
    const { stored, previous, meta } = await kept(app);
    expect(stored).toEqual(await app.contents());
    expect([previous, meta.previous?.replacedBy]).toEqual([box, 'open']);
});

test('the previous copy is never an empty model', async ({ app }) => {
    const box = await storeBox(app);
    for (let i = 0; i < 2; i++) {
        await app.command('new');
        await app.reload();
    }
    await openFile(app, { ...box, units: 'm' });
    await app.idle();
    const { stored, previous } = await kept(app);
    expect(previous, 'still the box').toEqual(box);
    expect(stored.units, 'the opened file').toBe('m');
});

test('while New and Open are done, undone and redone, the earlier model is in storage after every single write', async ({
    app,
}) => {
    const box = await storeBox(app);
    await app.page.evaluate((key) => {
        const set = Storage.prototype.setItem;
        window.moments = [];
        Storage.prototype.setItem = function (k, v) {
            set.call(this, k, v);
            if (k.startsWith(key))
                window.moments.push([localStorage.getItem(key), localStorage.getItem(`${key}.previous`)]);
        };
    }, KEY);
    const painted = { ...box, root: { ...box.root, colors: [[box.root.mesh.mesh.faces[0].id, '#c96f4a']] } };
    for (const replace of [() => app.command('new'), () => openFile(app, painted)]) {
        await replace();
        await app.idle();
        await app.press('Control+z');
        await app.idle();
        expect((await kept(app)).stored, 'undo stores the box again').toMatchObject({ root: box.root });
        await app.press('Control+y');
        await app.idle();
        expect((await kept(app)).previous, 'redo keeps it again').toMatchObject({ root: box.root });
        await app.press('Control+z');
        await app.idle();
    }
    const moments = await app.page.evaluate(() => window.moments);
    expect(moments.length, 'three writes when a model is replaced, two when that is undone').toBe(20);
    const holdsBox = (text) => !!text && JSON.stringify(plain(text).root) === JSON.stringify(box.root);
    expect(moments.map((m) => m.some(holdsBox))).toEqual(moments.map(() => true));
});

test('redo that passes several models at once keeps the last one that is replaced', async ({ app }) => {
    await storeBox(app);
    await app.command('new');
    await line(app);
    const drawing = await app.contents();
    await app.command('new');
    await app.press('Control+z', 'Control+z', 'Control+z');
    await app.idle();
    await app.page.evaluate(() => {
        for (let i = 0; i < 3; i++) /** @type {HTMLElement} */ (document.querySelector('[data-cmd="redo"]')).click();
    });
    await app.idle();
    const { stored, previous } = await kept(app);
    expect(stored.root.mesh.mesh.vertices, 'the stored model is the new, empty one').toEqual([]);
    expect(previous).toEqual(drawing);
});

test('whichever write of New fails, the earlier model stays in storage, and saving goes on', async ({ app }) => {
    const box = await storeBox(app);
    for (const name of ['new', 'undo']) {
        await app.command(name);
        await app.idle();
    } // the record now tells of a copy
    await app.page.evaluate(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            if (k === window.refused) throw new DOMException('No room.', 'QuotaExceededError');
            set.call(this, k, v);
        };
    });
    for (const end of ['.previous', '', '.meta']) {
        await app.page.evaluate((key) => {
            window.refused = key;
        }, KEY + end);
        await app.command('new');
        await app.idle();
        const { stored, previous } = await kept(app);
        expect([stored, previous], `the write of ${KEY + end} fails`).toContainEqual(box);
        await app.page.evaluate(() => {
            window.refused = null;
        });
        if (end === '.meta') {
            // the copy says itself that it is there, and the record of an earlier one is not taken for its own
            await line(app);
            await app.idle();
            expect((await kept(app)).meta.previous, 'a copy, of which nothing more is known').toEqual({
                savedAt: null,
                replacedBy: null,
            });
            await app.command('undo');
        }
        await app.command('undo');
        await app.idle();
        expect([(await kept(app)).stored, (await app.session()).save]).toEqual([box, 'saved']);
    }
});

test('without room for the previous copy, New and Open leave the stored model, and the tab says so', async ({
    app,
}) => {
    const box = await storeBox(app);
    await fill(app);
    await openFile(app, { ...box, units: 'm' });
    await app.command('new');
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: box, previous: null });
    expect(await warning(app)).toMatch(/not saved automatically: the browser’s storage is full\. Use Save/);
    await app.command('undo');
    await app.idle();
    expect(await kept(app), 'back at the opened model, which would fit').toMatchObject({ stored: box, previous: null });
    await app.command('undo');
    expect((await app.contents()).root, 'back at the box').toEqual(box.root);
});

for (const [what, change] of /** @type {[string, (app: any, box?: any) => Promise<any>][]} */ ([
    ['a change', (app) => app.lines([Array.from({ length: 40 }, (_, i) => [i, 6 + (i % 2), 0])])],
    // a file larger than the stored model, and a change to it
    [
        'an opened file',
        async (app, box) => {
            await openFile(app, {
                ...box,
                defs: [{ ...box.root, id: 'd', name: 'Twice' }],
                insts: [1, 2].map((id) => ({
                    id: `i${id}`,
                    defId: 'd',
                    matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 9 * id, 0, 0, 1],
                })),
            });
            await line(app);
        },
    ],
])) {
    test(`New after ${what} that did not fit in storage leaves the stored model and the warning, and undo saves it once there is room`, async ({
        app,
    }) => {
        const box = await storeBox(app);
        await fill(app, (await storedText(app)).length + 1000); // for a copy of the box, and an empty model
        await change(app, box);
        await app.idle();
        const unsaved = await app.contents(),
            before = await kept(app);
        expect([before.stored, (await app.session()).save], 'the change does not fit').toEqual([box, 'failed']);
        await app.command('new');
        await line(app);
        await app.idle();
        expect(await kept(app), 'nothing was written').toEqual(before);
        expect(await warning(app)).toMatch(/not saved automatically: the browser’s storage is full\. Use Save/);
        await free(app);
        await app.press('Control+z', 'Control+z');
        await app.idle();
        expect((await kept(app)).stored).toEqual(unsaved);
        expect(await warning(app)).toBe('');
    });
}

test('New after an undo that did not fit in storage leaves the previous copy, which alone holds the model', async ({
    app,
}) => {
    await app.open('');
    await app.command('new');
    await line(app);
    const small = await app.contents(),
        box = await storeBox(app);
    await openFile(app, small);
    await app.idle();
    await fill(app);
    await app.command('undo');
    await app.command('new');
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: small, previous: box });
    expect(await warning(app)).toMatch(/not saved automatically: the browser’s storage is full\. Use Save/);
    await free(app);
    await app.command('undo');
    await app.idle();
    expect([(await kept(app)).stored, await warning(app)]).toEqual([box, '']);
    await app.command('new');
    await app.idle();
    expect(await kept(app), 'New replaces it again, now that it is stored').toMatchObject({
        stored: await app.contents(),
        previous: box,
    });
});

test('an empty model that did not fit in storage holds nothing back: after New, a drawing is saved once there is room', async ({
    app,
}) => {
    const box = await storeBox(app);
    await fill(app);
    await app.command('new');
    await app.command('new');
    await line(app);
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: box, previous: null });
    await free(app);
    await line(app, 8);
    await app.idle();
    expect(await kept(app)).toMatchObject({ stored: await app.contents(), previous: box });
});

test('a tab says when storage is full, and saves again when there is room', async ({ app }) => {
    const box = await storeBox(app);
    await fill(app);
    await line(app);
    await app.idle();
    expect((await kept(app)).stored, 'the last model that fitted').toEqual(box);
    expect(await warning(app)).toMatch(/not saved automatically: the browser’s storage is full\. Use Save/);
    await free(app);
    await line(app, 8);
    await app.idle();
    expect((await kept(app)).stored).toEqual(await app.contents());
    expect(await warning(app)).toBe('');
});

test('a tab says when storage is off', async ({ app }) => {
    await app.page.addInitScript(() =>
        Object.defineProperty(window, 'localStorage', {
            get() {
                throw new DOMException('Access is denied.', 'SecurityError');
            },
        }),
    );
    await app.open('');
    expect((await app.model()).groups.length, 'the sample opens').toBeGreaterThan(0);
    expect(await warning(app)).toMatch(/not saved automatically: storage is off in this browser\. Use Save/);
    await line(app, 20);
    await app.idle();
    expect((await app.session()).save).toBe('failed');
});

for (const [what, damage] of /** @type {[string, (t: string) => string][]} */ ([
    ['written by a later build', (t) => t.replace(/"formatVersion":"[^"]*"/, '"formatVersion":"2099-01-01"')],
    ['cut short', (t) => t.slice(0, -9)],
])) {
    test(`a stored model ${what} is left as it is, and an empty model opens that says it is not saved`, async ({
        app,
    }) => {
        await storeBox(app);
        const text = damage(await storedText(app));
        await app.page.evaluate(([key, t]) => localStorage.setItem(key, t), [KEY, text]);
        await app.open('');
        const { edges, groups } = await app.model(),
            said = await warning(app);
        await line(app);
        await app.command('new');
        await app.open('');
        expect((await storedText(app)) === text, 'the same text after an edit, New and leaving').toBe(true);
        expect([edges, groups.length]).toEqual([0, 0]);
        expect(said).toMatch(
            /not saved automatically: your stored model could not be opened, and was left as it is\. Use Save/,
        );
    });
}
