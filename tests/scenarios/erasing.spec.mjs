// "Erase this browser's data" (D008): it names and offers what exists only here, asks again, and then nothing is left or comes back.
import { expect, test } from './app.mjs';
import { asks, kept, line, storageOff, storeBox, warning } from './stored.mjs';

const ERASE = 'Erase this browser’s data';
/** Erases as a user does, with both questions, and answers once more when another tab stored a change after the second. */
async function erase(app) {
    await app.command('erase-data');
    await app.choose('Erase…');
    await app.choose(ERASE);
    if ((await app.status()).startsWith('Nothing was erased yet, because the models have changed'))
        await app.choose(ERASE);
    await expect.poll(() => app.status()).toMatch(/^This browser’s data was erased\./);
}
/** The names of all that the address keeps in the browser, as one tab finds them. */
const stored = (app) =>
    app.page.evaluate(async () => [
        ...Object.keys(localStorage),
        ...Object.keys(sessionStorage),
        ...(await indexedDB.databases()).map(({ name }) => name),
        ...(await caches.keys()),
        ...document.cookie.split('; ').filter(Boolean),
    ]);
/** What a start shows, without the ids, which are new each time. */
const start = async (app) => ({
    groups: (await app.model()).groups.map(({ name }) => name),
    faces: (await app.model()).faces,
    notices: await app.notices(),
    session: await app.session(),
    theme: await app.page.locator('#theme').inputValue(),
});
/** Everything after which a tab that is saved writes: an edit, undo, redo, New, a setting, hiding and leaving the page. */
async function useAll(tab) {
    await line(tab, 12);
    await tab.idle();
    await tab.press('Control+z', 'Control+y');
    await tab.command('new');
    await line(tab, 14);
    await tab.page.selectOption('#units', 'mm');
    await tab.page.selectOption('#theme', 'light');
    await tab.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        for (const event of ['beforeunload', 'pagehide']) window.dispatchEvent(new Event(event));
    });
    await tab.idle();
}

/** Keeps a change of the tab about to be written, as an init script: its autosave, which waits 300 ms, waits on until storage is empty. */
function writeLate() {
    const start = window.setTimeout;
    window.setTimeout = /** @type {any} */ (
        (act, delay, ...more) => {
            if (delay !== 300) return start(act, delay, ...more);
            const id = setInterval(() => {
                if (localStorage.length) return;
                clearInterval(id);
                act();
            }, delay);
            return id;
        }
    );
}
/** The second tab, by what it has to do with the stored model when the first one erases. */
const SECOND = {
    'that is saved': (tab) => tab.open(''),
    'with a change about to be written': async (tab) => {
        await tab.page.addInitScript(writeLate); // written between the last question and its answer, it would stop the erasing
        await tab.open('');
        await line(tab, 8);
    },
    'opened by a link': (tab) => tab.open('?sample'),
    'overtaken by the first': async (tab, app) => {
        await tab.open('');
        await line(app, 9);
        await app.idle();
    },
};
for (const [what, open] of Object.entries(SECOND))
    test(`after erasing, nothing is stored, a second tab ${what} writes nothing back, and the next start is a first visit`, async ({
        app,
        page,
        browserName,
    }) => {
        await app.open('');
        const first = await start(app);
        await storeBox(app);
        await app.command('new');
        await page.selectOption('#theme', 'dark');
        const tab = await app.another();
        await open(tab, app);
        // over http, as here, WebKit lets no script remove a cookie with `cookieStore`
        const cookies = browserName === 'webkit' ? [] : [{ name: 'later', value: '1', url: page.url() }];
        await page.context().addCookies(cookies);
        for (const { page } of [app, tab])
            await page.evaluate(async () => {
                sessionStorage.setItem('of a later build', '1');
                await caches.open('later');
                await new Promise((done) => {
                    const request = indexedDB.open('later');
                    request.onsuccess = () => done(request.result.close());
                });
            });
        expect((await stored(tab)).length, 'there is something of each kind').toBeGreaterThan(6 + cookies.length);

        await erase(app);
        await expect.poll(() => stored(tab)).toEqual([]);
        for (const each of [tab, app]) {
            await useAll(each);
            expect(await stored(each)).toEqual([]);
            expect(await warning(each)).toMatch(
                /not saved automatically: .* \[Save a file\] \[Keep this model here\]$/,
            );
        }
        const next = await app.another();
        await next.open('');
        expect(await start(next)).toEqual(first);
        expect([await stored(app), await stored(tab)]).toEqual([[], []]);
    });

test('erasing stops a tab of a first visit too, where nothing is stored yet', async ({ app }) => {
    await app.open('');
    const tab = await app.another();
    await tab.open('');
    await erase(app);
    await expect.poll(async () => (await tab.session()).save).toBe('paused');
    for (const each of [tab, app]) await useAll(each);
    expect(await stored(app)).toEqual([]);
});

/** Holds back what the tab hears of an erasing, as an init script, until `held()` is called there. */
function hearLate() {
    const { set } = Object.getOwnPropertyDescriptor(BroadcastChannel.prototype, 'onmessage');
    Object.defineProperty(BroadcastChannel.prototype, 'onmessage', {
        set(hear) {
            set.call(this, (e) => {
                window.held = () => hear(e);
            });
        },
    });
}
for (const [what, write] of /** @type {[string, (tab: any) => Promise<any>][]} */ ([
    ['a model', (tab) => line(tab)],
    ['a setting', (tab) => tab.page.selectOption('#theme', 'dark')],
]))
    test(`${what} that a second tab stores before it hears of the erasing is erased too`, async ({ app }) => {
        await app.open('');
        const tab = await app.another();
        await tab.page.addInitScript(hearLate);
        await tab.open('');
        await erase(app);
        await tab.page.waitForFunction(() => 'held' in window);
        await write(tab);
        await tab.idle();
        // in WebKit one tab sees what another wrote a little later
        await expect.poll(async () => (await stored(app)).length, 'the late write').toBeGreaterThan(0);
        await tab.page.evaluate(() => window.held());
        await expect.poll(() => stored(app)).toEqual([]);
        await useAll(tab);
        expect(await stored(app)).toEqual([]);
    });

test('a tab that hears of the erasing late leaves the model that another tab was told to keep since', async ({
    app,
}) => {
    const box = await storeBox(app),
        tab = await app.another();
    await tab.page.addInitScript(hearLate);
    await tab.open('');
    await erase(app);
    await app.choose('Keep this model here');
    await tab.page.waitForFunction(() => 'held' in window);
    await tab.page.evaluate(() => window.held());
    await expect.poll(() => warning(tab)).toMatch(/the stored model was removed|another tab has changed/);
    await useAll(tab);
    expect((await kept(app)).stored).toEqual(box);
    expect((await app.session()).save).toBe('saved');
});

test('before erasing, the open model, the one that another tab stored and the previous copy are named and offered as files', async ({
    app,
}) => {
    const box = await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    await app.command('erase-data');
    expect(await app.notices()).toEqual([
        'This removes the models and the settings that Plumbline keeps in this browser. Unless you saved them as files, these are only here: the open model and the previous copy. [Save the open model] [Save the previous copy] [Erase…] [Cancel]',
    ]);
    const drawing = await app.contents(),
        tab = await app.another();
    await tab.open('?empty');
    await line(tab, 20);
    await tab.command('erase-data');
    expect((await tab.notices()).at(-1)).toContain(
        'these are only here: the open model, the stored model, and the previous copy.',
    );
    for (const [label, name, model] of [
        ['Save the open model', 'model.plumbline.json', await tab.contents()],
        ['Save the stored model', 'stored-model.plumbline.json', drawing],
        ['Save the previous copy', 'previous-model.plumbline.json', box],
    ]) {
        const file = await tab.download(() => tab.choose(label));
        expect([file?.name, JSON.parse(file?.bytes.toString() ?? '')]).toEqual([name, model]);
    }
    await tab.choose('Erase…');
    expect((await tab.notices()).at(-1), 'it asks once more').toBe(
        `Erase it all now? Plumbline cannot bring it back. Unless you saved them as files, these are only here: the stored model and the previous copy. An open tab shows its model until you close it. [${ERASE}] [Cancel]`,
    );
    expect(await kept(app), 'nothing is erased yet').toMatchObject({ stored: drawing, previous: box });
    await tab.choose('Cancel');
    expect(await tab.notices()).toHaveLength(1);
    expect(await kept(app)).toMatchObject({ stored: drawing, previous: box });
});

test('a sample that nobody changed is not called a model that exists only here', async ({ app }) => {
    await app.open('');
    await app.command('erase-data');
    expect(await app.notices()).toEqual([
        'This removes the models and the settings that Plumbline keeps in this browser. [Erase…] [Cancel]',
    ]);
});

test('after erasing, “Keep this model here” stores the open model and the settings again', async ({ app, page }) => {
    await storeBox(app);
    await page.selectOption('#theme', 'dark');
    await erase(app);
    await line(app, 8);
    const mine = await app.contents();
    await app.choose('Keep this model here');
    expect(await warning(app)).toBe('');
    await app.reload();
    expect([await app.contents(), await page.locator('#theme').inputValue()]).toEqual([mine, 'dark']);
});

test('a model that was only brought back is named before erasing, also when other models took its place in the browser', async ({
    app,
}) => {
    const box = await storeBox(app),
        tab = await app.another();
    await tab.open('');
    for (const y of [8, 9]) {
        await app.command('new');
        await line(app, y);
        await app.idle();
    }
    await tab.command('erase-data');
    expect((await tab.notices()).at(-1)).toContain(
        'these are only here: the open model, the stored model, and the previous copy.',
    );
    const file = await tab.download(() => tab.choose('Save the open model'));
    expect(JSON.parse(file?.bytes.toString() ?? '')).toEqual(box);
});

test('after erasing, leaving asks in every tab that shows a model which was only brought back, until it is saved as a file', async ({
    app,
}) => {
    await storeBox(app);
    const tabs = [await app.another(), await app.another()];
    for (const tab of tabs) await tab.open('');
    await erase(tabs[0]);
    for (const tab of tabs) {
        await expect.poll(async () => (await tab.session()).save).toBe('paused');
        expect(await asks(tab)).toBe(true);
        await tab.command('erase-data');
        expect((await tab.notices()).at(-1), 'asked again, it names the model').toContain('only here: the open model.');
        await tab.command('save');
        expect(await asks(tab), 'saved as a file').toBe(false);
    }
});

test('after erasing, leaving asks about the previous model that was restored, and about the one that undo leads back to', async ({
    app,
}) => {
    await storeBox(app);
    await app.command('new');
    await line(app);
    await app.idle();
    const tab = await app.another();
    await tab.open('');
    await tab.choose('Restore the previous model');
    await tab.idle();
    await erase(tab);
    expect(await asks(tab)).toBe(true);
    await tab.command('save');
    expect(await asks(tab), 'undo leads back to the line').toBe(true);
    await tab.command('undo');
    await tab.command('save');
    expect(await asks(tab), 'both models are in files').toBe(false);
});

test('what was drawn after the last question is not erased before it is named', async ({ app }) => {
    await app.open('');
    await app.command('erase-data');
    await app.choose('Erase…');
    await app.command('new');
    await line(app);
    await app.idle();
    const { stored: drawing } = await kept(app);
    await app.choose(ERASE);
    await expect.poll(() => app.status()).toMatch(/^Nothing was erased yet, because the models have changed/);
    await expect
        .poll(async () => (await app.notices()).at(-1))
        .toMatch(/^Erase it all now\? .* only here: the open model\./);
    expect((await kept(app)).stored).toEqual(drawing);
    await app.choose(ERASE);
    await expect.poll(() => stored(app)).toEqual([]);
});

test('after erasing, a tab that loads the model of another tab stores its settings again, and not once that is undone', async ({
    app,
}) => {
    await storeBox(app);
    const tab = await app.another(),
        theme = async () => JSON.parse(await app.page.evaluate(() => localStorage.getItem('plumbline.prefs'))).theme;
    await tab.open('');
    await erase(app);
    await app.choose('Keep this model here');
    await expect.poll(() => warning(tab)).toMatch(/\[Load the other\]$/);
    await tab.choose('Load the other');
    await expect.poll(async () => (await tab.session()).save).toBe('saved');
    await tab.page.selectOption('#theme', 'dark');
    expect(await theme()).toBe('dark');
    await tab.command('undo');
    await tab.page.selectOption('#theme', 'light');
    expect(await theme()).toBe('dark');
});

test('where the browser refuses storage and word between tabs, Plumbline starts all the same', async ({ app }) => {
    await app.page.addInitScript(storageOff);
    await app.page.addInitScript(() => {
        Object.defineProperty(window, 'BroadcastChannel', {
            value: function refused() {
                throw new DOMException('The operation is insecure.', 'SecurityError');
            },
        });
    });
    await app.open('');
    expect((await app.model()).groups).not.toEqual([]);
    expect(await warning(app)).toMatch(/storage is off in this browser/);
});

test('what the browser does not offer, or does not erase, does not keep the rest from being erased', async ({
    app,
}) => {
    await app.page.addInitScript(() => Object.defineProperty(window, 'cookieStore', { value: undefined }));
    await app.open('');
    const keep = () => app.page.evaluate(() => caches.open('later').then(() => {}));
    await keep();
    await erase(app);
    expect(await stored(app)).toEqual([]);
    await keep();
    await app.page.context().addCookies([{ name: 'later', value: '1', url: app.page.url() }]);
    await app.command('erase-data');
    await app.choose('Erase…');
    await app.choose(ERASE);
    await expect.poll(() => app.status()).toMatch(/did not erase everything/);
    expect(await stored(app)).toEqual(['later=1']);
});

test('erasing says so when storage is off, and when the browser does not erase everything', async ({ app }) => {
    const tab = await app.another();
    await tab.page.addInitScript(storageOff);
    await tab.open('');
    await tab.command('erase-data');
    expect((await tab.session()).status).toEqual({
        text: 'Nothing was erased: storage is off in this browser.',
        error: true,
    });
    await app.open('');
    await app.page.evaluate(
        () =>
            new Promise((done) => {
                const request = indexedDB.open('held open');
                request.onsuccess = () => {
                    window.held = request.result; // the browser closes a connection that nothing refers to, and erases it then
                    done(null);
                };
            }),
    );
    await app.command('erase-data');
    await app.choose('Erase…');
    await app.choose(ERASE);
    await expect.poll(() => app.session()).toMatchObject({ status: { error: true } });
    expect(await app.status()).toMatch(/did not erase everything\. Its own settings can clear the data of this site\./);
});

test('privacy: in a window 600 pixels wide too, the page about it and the erasing are in reach, and the link says nothing of the model', async ({
    app,
    page,
}) => {
    await page.setViewportSize({ width: 600, height: 700 });
    await storeBox(app);
    const link = page.getByRole('link', { name: 'Privacy' }),
        button = page.locator('#tools').getByRole('button', { name: ERASE });
    for (const each of [link, button]) {
        await each.scrollIntoViewIfNeeded();
        await expect(each).toBeInViewport({ ratio: 1 });
    }
    await expect(link).toHaveAttribute(
        'href',
        'https://github.com/briangbrown/Commonplace-Kernel-Modeler/blob/main/docs/guide/explanation/privacy.md',
    );
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await app.command('erase-data');
    for (const label of ['Save the open model', 'Erase…', 'Cancel'])
        await expect(page.locator('#notices').getByRole('button', { name: label })).toBeInViewport({ ratio: 1 });
});
