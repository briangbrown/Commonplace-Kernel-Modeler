// Start-up and the sample building.
import { addressOf, App, expect, started, test } from './app.mjs';
import { storeBox, storedText } from './stored.mjs';

test('the sample building opens whole', async ({ app }) => {
    await app.open('?sample');
    const m = await app.model(),
        posts = m.groups.filter((g) => g.name === 'Post');
    expect(m, 'sample walls are one closed solid with no problems').toMatchObject({ solids: 1, open: 0 });
    expect(
        [posts.length, new Set(posts.map((p) => p.definition)).size],
        'porch has four posts sharing one definition',
    ).toEqual([4, 1]);
    expect(
        m.groups.map((g) => [g.name, g.solids, g.open]),
        'every group definition validates',
    ).toEqual(
        ['Roof', 'Floor', 'Porch deck', 'Post', 'Post', 'Post', 'Post', 'Porch roof'].map((name) => [name, 1, 0]),
    );
});

// ── A start that fails (D001-4): one page that names the cause and says what to do. ──

/** The message in place of the drawing area. */
const failure = (page) =>
    page.getByRole('alert').filter({ has: page.getByRole('heading', { name: 'Plumbline could not start' }) });
/** Stands in for a file of the site, or for its page, which is `index.html`. `change` gives the new text from the old one. */
const replaceFile = (page, name, change) =>
    page.route(addressOf(name), async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: change(await response.text(), response.url()) });
    });

test('without WebGL 2 the page names the cause and what to do, and the stored model is there when it is back', async ({
    page,
    address,
}) => {
    const app = new App(page, address), // not the fixture, because this page must report an error
        box = await storeBox(app),
        stored = await storedText(app);
    await page.addInitScript(() => {
        const { getContext } = HTMLCanvasElement.prototype;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
            return kind === 'webgl2' && !sessionStorage.acceleration ? null : getContext.call(this, kind, ...rest);
        };
    });
    await page.goto(address);
    await expect(failure(page)).toContainText('It draws with WebGL 2, which this browser does not offer now.');
    await expect(failure(page)).toContainText('The model kept in this browser is unchanged.');
    await expect(failure(page)).toContainText('start.unsupported.');
    await expect(page.locator('button:enabled'), 'no other button works').toHaveText(['Reload']);
    await page.keyboard.press('Control'); // a key of the tools, of which there is none
    expect(await page.evaluate(() => plumbline.errors()), 'the key does nothing').toEqual([]);
    expect((await storedText(app)) === stored, 'the stored text is as it was').toBe(true);

    await page.evaluate(() => sessionStorage.setItem('acceleration', 'on'));
    await page.keyboard.press('Enter'); // on Reload, which has the focus
    await page.waitForFunction(() => !document.querySelector('#loading'));
    await started(page);
    expect(await app.contents()).toEqual(box);
});

for (const [
    what,
    file,
    change,
    words,
] of /** @type {[string, string, (text: string, address: string) => string, RegExp][]} */ ([
    [
        'when the kernel does not load, the page says so',
        'kernel.js',
        (_, address) =>
            `export * from '${address}?whole';
             export const loadKernel = async () => { throw new Error('a part is missing'); };`,
        /The geometry kernel, which makes every shape, did not load\..*start\.kernel-failed\. .*a part is missing/,
    ],
    [
        'any other failure of the start is told too',
        'index.html',
        (page) => page.replace('id="swatches"', 'id="gone"'),
        /Something went wrong while it started\..*start\.failed\. /,
    ],
    [
        'an application that fails at its very end does not open half',
        'app.js',
        (app) => `${app}\nthrow new Error('cut off');`,
        /A part of it did not load, or its parts do not fit together\..*start\.load-failed\. .*cut off/,
    ],
]))
    test(what, async ({ page, address }) => {
        await replaceFile(page, file, change);
        await page.goto(file === 'index.html' ? `${address}index.html` : address);
        await expect(failure(page)).toHaveText(words);
        await expect(page.getByRole('button', { name: 'Reload' })).toBeFocused();
        await expect(page.locator('#notices')).toBeEmpty();
    });

test('a browser too old for the application is told so too', async ({ page, address }) => {
    await page.addInitScript(() => delete (/** @type {any} */ (Object).hasOwn)); // newer than the rest of what boot.js uses
    await replaceFile(page, 'app.js', (app) => `${app}\n#`); // stands for a syntax that the browser does not know
    await page.goto(address);
    await expect(failure(page)).toContainText('start.load-failed.');
});

test('a page on which no script runs gives a hint after 10 seconds, and a slow start does not', async ({
    page,
    address,
}) => {
    const hint = page.getByText('If nothing happens, JavaScript is off, or a part of Plumbline did not load.');
    await page.route(addressOf('kernel.js'), () => {}); // never arrives, and so the page is never loaded in full
    await page.route(addressOf('boot.js'), (route) => route.abort());
    await page.goto(address, { waitUntil: 'commit' });
    await expect(page.getByText('Loading the kernel…')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getAnimations().length), 'the styles are there').toBe(1);
    await expect(hint).toBeHidden();
    // moves the clock of the page's one animation, which waits
    const wait = await page.evaluate(() => {
        const [animation] = document.getAnimations(),
            { delay } = animation.effect.getTiming();
        animation.currentTime = delay;
        return delay;
    });
    expect(wait).toBe(10_000);
    await expect(hint).toBeVisible();

    await page.unroute(addressOf('boot.js'));
    await page.goto(address, { waitUntil: 'commit' });
    await expect(hint).toHaveCount(0);
    await expect(page.getByText('Loading the kernel…')).toBeVisible();
});
