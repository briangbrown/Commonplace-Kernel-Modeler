// The notice that says that the site has another build than the page, and what the user gets for choosing it (D006).
// tests/scenarios/two-builds.spec.mjs has two real builds. Here the list of the site, build.json, names another commit.
import { frozen } from '../fixtures/index.mjs';
import { addressOf, App, expect, started, test } from './app.mjs';
import { asks, fill, KEY, kept, line, openFile, storageOff, storeBox, warning } from './stored.mjs';

const OFFER = 'Update available. Reload the page to use it. Undo cannot go back past a reload. [Reload] [Close]',
    LOST = 'Update available. A reload would lose this model, because it is saved nowhere.',
    LOST_TO_UNDO =
        'A reload would lose a model that only Undo or Redo brings back, and that is saved nowhere. [Reload all the same] [Close]',
    ASKING = 'Asking the site for the update…',
    OPENING = 'A file is being opened. Reload when that is done, or cancel it first.',
    UNREACHED = 'The update cannot be reached now, so nothing was reloaded. Try again later.';
const NEWER = 'b'.repeat(40),
    NEWEST = 'c'.repeat(40);
const list = (commit) => ({ product: 'plumbline', release: '9.9.9', commit, kernel: '9.9.9', files: [] });

/** Makes the site answer so when it is asked for its list. Answers with the requests, one entry each. */
async function siteSays(page, answer) {
    const asked = [];
    await page.unroute('**/build.json');
    await page.route('**/build.json', (route) => {
        asked.push(route.request().url());
        return route.fulfill(typeof answer === 'string' ? { body: answer } : { json: answer });
    });
    return asked;
}
/** Makes the site wait with its answer until `release` is called. */
async function siteWaits(page) {
    let release = () => {};
    const released = new Promise((done) => {
        release = () => done(null);
    });
    await page.unroute('**/build.json');
    await page.route('**/build.json', async (route) => {
        await released;
        await route.fulfill({ json: list(NEWER) });
    });
    return release;
}
/** The tab gets the focus again, or Back shows it, so many minutes after the last time that the clock was moved on. */
async function returnAfter(page, minutes, event = 'focus') {
    await page.bringToFront(); // Firefox draws nothing in a window that another one hides
    await page.clock.fastForward(minutes * 60_000);
    await page.evaluate((name) => window.dispatchEvent(new Event(name)), event);
}
/** What the notice bar says of an update, or nothing. */
const offer = async (app) => (await app.notices()).find((text) => text.startsWith('Update')) ?? '';
/** A button of the notice. `app.choose()` also waits for the page that it was on, and a click here may reload that one. */
const button = (page, name) => page.locator('#notice-update').getByRole('button', { name, exact: true });
/** Counts the times that the page is loaded from now on. */
function loads(page) {
    const seen = [];
    page.on('load', () => seen.push(page.url()));
    return seen;
}
/** Waits until the page was reloaded and has started again, whatever it was asked before. */
async function reloadedBy(page, act) {
    const loaded = page.waitForEvent('load');
    await act();
    await loaded;
    await started(page);
}

test('another build is offered without taking the focus or ending a tool, and nothing but a click reloads the page', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await storeBox(app);
    const seen = loads(page);
    await app.press('l');
    await app.click([1, 1, 3]);
    const focus = () => page.evaluate(() => document.activeElement.outerHTML),
        before = await focus();
    await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await expect(page.locator('#notice-update').getByRole('status'), 'it is read out').toContainText(
        'Update available.',
    );
    expect(await offer(app)).toBe(OFFER);
    expect(await focus(), 'it takes no focus').toBe(before);
    await app.click([3, 1, 3]);
    await app.press('Escape');
    await app.idle();
    const model = await app.contents();
    expect((await app.model()).edges, 'the line that was begun is drawn').toBe(13);
    expect(seen, 'the page is as it was opened').toEqual([]);

    await reloadedBy(page, () => button(page, 'Reload').click());
    expect(await app.contents(), 'the model is there again, with the last line').toEqual(model);
    expect(seen).toHaveLength(1);
});

test('the site is asked at the start, and then when the tab gets the focus, but not twice within 10 minutes', async ({
    app,
    page,
}) => {
    await page.clock.install();
    const asked = await siteSays(page, list(NEWER));
    await app.open();
    await expect.poll(() => offer(app)).toBe(OFFER);
    expect(asked).toHaveLength(1);
    await returnAfter(page, 9);
    await returnAfter(page, 0.9);
    expect(asked, 'too soon').toHaveLength(1);
    await returnAfter(page, 0.1);
    await expect.poll(() => asked.length).toBe(2);
    await returnAfter(page, 9.9);
    await returnAfter(page, 0.1);
    await expect.poll(() => asked.length, 'counted from the last time').toBe(3);
});

test('a page that Back shows again as it was left asks for the build too', async ({ app, page }) => {
    await page.clock.install();
    await app.open();
    const asked = await siteSays(page, list(NEWER));
    await returnAfter(page, 9.9, 'pageshow');
    expect(asked, 'too soon').toEqual([]);
    await returnAfter(page, 0.1, 'pageshow');
    await expect.poll(() => offer(app)).toBe(OFFER);
});

test('a build whose notice was closed is not offered again, another one is, and a site that goes back takes the offer back', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await app.open();
    const own = await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#build')).dataset.commit);
    /** The site has this build now, and the tab gets the focus 10 minutes later. */
    const comes = async (commit) => {
        const asked = await siteSays(page, list(commit));
        await returnAfter(page, 10);
        await expect.poll(() => asked.length).toBe(1);
    };
    await comes(NEWER);
    await expect.poll(() => offer(app)).toBe(OFFER);
    await app.choose('Close');
    expect(await offer(app)).toBe('');
    await comes(NEWER);
    await comes(NEWEST); // after it, so that the answer before has been dealt with
    await expect.poll(() => offer(app), 'a third build').toBe(OFFER);
    await comes(own);
    await expect.poll(() => offer(app), 'the site has the build of this page again').toBe('');
    await comes(NEWER);
    await comes(NEWEST);
    await expect.poll(() => offer(app), 'the third was not closed').toBe(OFFER);
});

test('the build that was closed stays closed in this tab, and is offered in another', async ({ app, page }) => {
    await page.clock.install();
    await siteSays(page, list(NEWER));
    await app.open();
    await expect.poll(() => offer(app)).toBe(OFFER);
    await app.choose('Close');
    const asked = await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await expect.poll(() => asked.length).toBe(1);
    await app.drawn();
    expect(await offer(app)).toBe('');
    const other = await app.another();
    await siteSays(other.page, list(NEWER));
    await other.open();
    await expect.poll(() => offer(other)).toBe(OFFER);
});

for (const [
    what,
    answer,
] of /** @type {[string, import('@playwright/test').Route['fulfill'] extends (o: infer O) => any ? O : never][]} */ ([
    ['is not there', { status: 404, json: list(NEWER) }],
    ['is a page', { contentType: 'text/html', body: '<h1>There is no page at this address</h1>' }],
    ['is empty', { json: null }],
    ['is of another product', { json: { ...list(NEWER), product: 'another' } }],
    ['names no commit', { json: { ...list(NEWER), commit: { toString: 'b' } } }],
    ['does not know its commit', { json: list('unknown') }],
]))
    test(`a list that ${what} offers nothing and says nothing`, async ({ page, address }) => {
        await page.route('**/build.json', (route) => route.fulfill(answer));
        const answered = page.waitForResponse('**/build.json');
        await page.goto(address);
        await started(page);
        await (await answered).finished();
        await page.evaluate(() => plumbline.idle());
        expect(await page.evaluate(() => plumbline.errors())).toEqual([]);
        await expect(page.locator('#notices')).toBeEmpty();
    });

test('without a network nothing is offered, and an offer that cannot be reached any more changes nothing', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because the browser reports each request that fails
    await page.clock.install();
    await page.route('**/build.json', (route) => route.abort('internetdisconnected'));
    await app.open();
    await app.drawn();
    expect(await offer(app)).toBe('');
    await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await expect.poll(() => offer(app)).toBe(OFFER);

    const seen = loads(page);
    await page.unroute('**/build.json');
    const asked = page.waitForRequest('**/build.json');
    await page.route('**/build.json', () => {}); // a network that takes the request and never answers
    await button(page, 'Reload').click();
    await asked;
    expect(await app.status()).not.toBe(UNREACHED);
    await page.clock.runFor(10_000);
    await expect.poll(() => app.status()).toBe(UNREACHED);
    expect([await offer(app), seen]).toEqual([OFFER, []]);
});

test('a page that no build has stamped asks for nothing', async ({ app, page, address }) => {
    const asked = await siteSays(page, list(NEWER));
    for (const stamp of ['<p id="build">Development copy</p>', '<p id="build" data-commit="unknown">Unknown</p>']) {
        await page.unroute(address);
        await page.route(address, async (route) => {
            const response = await route.fetch();
            await route.fulfill({ response, body: (await response.text()).replace(/<p id="build".*?<\/p>/, stamp) });
        });
        await app.open('');
        await app.idle();
    }
    expect(asked).toEqual([]);
});

// ── No work is lost for an update ──

/** Opens Plumbline with a kernel whose push waits until `release` is called. */
async function withSlowPush(app) {
    await app.page.route(addressOf('kernel.js'), (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `
        export * from '${route.request().url()}?whole';
        import * as kernel from '${route.request().url()}?whole';
        export const offset = async (...given) => { if (!given[2]?.dryRun) await window.held; return kernel.offset(...given); };`,
        }),
    );
}

/** Begins to push the top of the box two feet up, with that kernel. */
async function beginPush(app) {
    const { page } = app;
    await page.evaluate(() => {
        window.held = new Promise((done) => {
            window.release = done;
        });
    });
    const top = await app.at([2, 2, 3]);
    await page.keyboard.press('p');
    await page.mouse.click(top.x, top.y);
    await page.mouse.move(top.x, top.y - 40, { steps: 4 });
    await page.keyboard.type(`2'`);
    await page.keyboard.press('Enter');
}
/** Set-up: a box is stored, and another build is offered. */
async function offeredOverBox(app) {
    await storeBox(app);
    await siteSays(app.page, list(NEWER));
    await app.reload();
}
/** Set-up: the same, but of the two models before the box the first is stored nowhere any more, and only Undo brings it back. */
async function offeredOverThird(app) {
    await siteSays(app.page, list(NEWER));
    await app.open('');
    for (const y of [4, 5]) {
        await app.command('new');
        await line(app, y);
        await app.idle();
    }
    await app.command('new');
    await app.box(6, 4, 3);
    await app.idle();
    expect((await app.session()).save).toBe('saved');
}

for (const [label, set, before] of /** @type {const} */ ([
    ['Reload', offeredOverBox, OFFER],
    ['Reload all the same', offeredOverThird, `Update available. ${LOST_TO_UNDO}`],
]))
    test(`with “${label}”, an edit that is still running is done and stored before the page reloads`, async ({
        app,
        page,
    }) => {
        await withSlowPush(app);
        await set(app);
        await expect.poll(() => offer(app)).toBe(OFFER);
        if (before !== OFFER) await button(page, 'Reload').click();
        await expect.poll(() => offer(app), 'the open model is not named').toBe(before);
        const { undo } = await app.session();
        await beginPush(app);
        const seen = loads(page),
            reached = page.waitForResponse('**/build.json');
        await button(page, label).click();
        await (await reached).finished();
        expect((await app.session()).undo, 'the push has not ended').toBe(undo);
        expect(seen).toEqual([]);
        await reloadedBy(page, () => page.evaluate(() => window.release()));
        expect((await app.model()).volume, 'two feet higher').toBeCloseTo(6 * 4 * 5, 2);
    });

test('a name that is being typed is taken before the page reloads, and a group that is edited keeps its edits', async ({
    app,
    page,
}) => {
    await storeBox(app);
    await app.press('Control+a', 'g');
    await siteSays(page, list(NEWER));
    await app.reload();
    await expect.poll(() => offer(app)).toBe(OFFER);
    await app.press('Space');
    await app.click([2, 2, 3], { count: 2 });
    expect((await app.session()).editing, 'the group is being edited').not.toBeNull();
    await app.press('l');
    await app.click([1, 1, 3]);
    await app.click([3, 1, 3]);
    await app.press('Escape', 'Space');
    const edited = (await app.contents()).defs[0].mesh.mesh;
    await app.press('Escape');
    await page.fill('#group-name', 'Plinth');
    // as WebKit does on a Mac: a click on a button leaves the focus where it is
    await button(page, 'Reload').evaluate((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));
    await reloadedBy(page, () => button(page, 'Reload').click());
    expect((await app.model()).groups.map((g) => g.name)).toEqual(['Plinth']);
    expect((await app.contents()).defs[0].mesh.mesh).toEqual(edited);
});

test('a name that is typed while the site is asked is taken too', async ({ app, page }) => {
    await storeBox(app);
    await app.press('Control+a', 'g');
    await siteSays(page, list(NEWER));
    await app.reload();
    await app.press('Control+a');
    await expect.poll(() => offer(app)).toBe(OFFER);
    const release = await siteWaits(page);
    await button(page, 'Reload').click();
    await expect.poll(() => app.status(), 'the page says what it waits for').toBe(ASKING);
    await page.fill('#group-name', 'Plinth');
    await reloadedBy(page, release);
    expect((await app.model()).groups.map((g) => g.name)).toEqual(['Plinth']);
});

/** Set-up: a line was drawn in a tab that is not saved, and the user was told that a reload would lose it. */
async function toldOfLoss(app) {
    await siteSays(app.page, list(NEWER));
    await app.open('?empty');
    await line(app, 4);
    await expect.poll(() => offer(app)).toBe(OFFER);
    await button(app.page, 'Reload').click();
    await expect(app.page.locator('#notice-update')).toContainText(LOST);
}

test('“Close” takes back a reload that still waits for the site', async ({ app, page }) => {
    await toldOfLoss(app);
    const seen = loads(page),
        release = await siteWaits(page);
    await button(page, 'Reload all the same').click();
    await expect.poll(() => app.status()).toBe(ASKING);
    await app.choose('Close');
    expect(await app.status()).toBe('');
    await line(app, 5);
    const answered = page.waitForResponse('**/build.json');
    release();
    await (await answered).finished();
    await app.idle();
    expect([await offer(app), seen, (await app.model()).edges]).toEqual(['', [], 2]);
});

test('“Reload all the same” gives up no more than the notice named: what would be lost since is named first', async ({
    app,
    page,
}) => {
    await toldOfLoss(app);
    const seen = loads(page),
        release = await siteWaits(page);
    await button(page, 'Reload all the same').click();
    await expect.poll(() => app.status()).toBe(ASKING);
    await app.command('new');
    await line(app, 5);
    release();
    await expect.poll(() => app.status(), 'the site is no longer asked').not.toBe(ASKING);
    expect(await offer(app)).toBe(`${LOST} ${LOST_TO_UNDO.replace('[', '[Save a file] [')}`);
    expect([seen, (await app.model()).edges]).toEqual([[], 1]);
    await reloadedBy(page, () => button(page, 'Reload all the same').click());
});

test('“Reload all the same” waits too while a file is being opened', async ({ app, page }) => {
    await toldOfLoss(app);
    const script = addressOf('runner-worker.js'),
        begun = page.waitForRequest(script),
        seen = loads(page);
    await page.route(script, () => {}); // never arrives
    const chooser = page.waitForEvent('filechooser');
    await page.click('[data-cmd="open"]');
    await (await chooser).setFiles(frozen[0].path);
    await begun;
    await button(page, 'Reload all the same').click();
    await expect.poll(() => app.status()).toBe(OPENING);
    expect(await offer(app)).toContain(LOST);
    expect(seen).toEqual([]);
    await app.choose('Cancel');
});

for (const [what, act] of /** @type {[string, (app: App) => Promise<any>][]} */ ([
    ['it is downloaded', (app) => app.download(() => app.choose('Download it'))],
    ['its notice is closed', (app) => app.page.locator('#notice-previous').getByText('Close').click()],
]))
    test(`the notice names a previous model that only this tab still has, until ${what}`, async ({ app, page }) => {
        await storeBox(app);
        await page.evaluate((key) => localStorage.setItem(`${key}.previous`, '{"product":'), KEY);
        await siteSays(page, list(NEWER));
        await app.reload();
        await app.choose('Restore the previous model');
        await app.command('new'); // the box becomes the previous copy
        await app.idle();
        expect(await warning(app)).toContain('This browser no longer keeps it');
        await button(page, 'Reload').click();
        await expect
            .poll(() => offer(app))
            .toBe(
                'Update available. A reload would lose the previous model, which only this tab still has. [Reload all the same] [Close]',
            );
        await act(app);
        expect(await offer(app)).toBe(OFFER);
    });

test('the notice stops naming the open model once this browser keeps it', async ({ app }) => {
    await toldOfLoss(app);
    await app.choose('Keep this model here');
    await expect.poll(() => offer(app)).toBe(OFFER);
});

test('a warning that comes after the offer stands above it', async ({ app, page }) => {
    await page.clock.install();
    await storeBox(app);
    await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await expect.poll(() => offer(app)).toBe(OFFER);
    await fill(app);
    await line(app, 8);
    await app.idle();
    expect(await app.notices()).toEqual([expect.stringContaining('storage is full.'), OFFER]);
});

test('what the notice says of a loss is not read out again at each edit', async ({ app, page }) => {
    await offeredOverThird(app);
    await button(page, 'Reload').click();
    await expect.poll(() => offer(app)).toBe(`Update available. ${LOST_TO_UNDO}`);
    await page.evaluate(() => {
        window.said = [];
        new MutationObserver((changes) => window.said.push(...changes.map(({ target }) => target.textContent))).observe(
            document.querySelector('#notice-update'),
            { childList: true, characterData: true, subtree: true },
        );
    });
    await line(app, 7);
    await app.idle();
    await line(app, 8);
    await app.idle();
    expect(await page.evaluate(() => window.said)).toEqual([]);
});

for (const [what, set] of /** @type {[string, (app: App) => Promise<any>][]} */ ([
    ['that a link opened', (app) => app.open('?empty').then(() => line(app, 4))],
    [
        'whose storage is full',
        (app) =>
            storeBox(app)
                .then(() => fill(app))
                .then(() => line(app, 8)),
    ],
    [
        'without storage',
        async (app) => {
            await app.page.addInitScript(storageOff);
            await app.open('');
            await line(app, 4);
        },
    ],
    [
        'whose model another tab replaced',
        async (app) => {
            await storeBox(app);
            await line(app, 8);
            await app.idle();
            const other = await app.another();
            await other.open('');
            await line(other, 9);
            await other.idle();
            await line(other, 10);
            await other.idle();
            await expect.poll(async () => (await app.session()).save).toBe('paused');
            await line(app, 7);
        },
    ],
]))
    test(`in a tab ${what}, the notice says that a reload loses the model, and a file saves it`, async ({
        app,
        page,
    }) => {
        await page.clock.install();
        await set(app);
        await app.drawn();
        await siteSays(page, list(NEWER));
        await returnAfter(page, 10);
        await expect.poll(() => offer(app)).toBe(OFFER);
        const warnings = await app.notices();
        expect(warnings.at(-1), 'below the warning about saving').toBe(OFFER);
        expect(warnings).toHaveLength(2);

        const seen = loads(page);
        await button(page, 'Reload').click();
        await expect(page.locator('#notice-update')).toContainText(LOST);
        expect(await offer(app)).toBe(`${LOST} [Save a file] [Reload all the same] [Close]`);
        expect(seen).toEqual([]);
        const model = await app.contents();
        const file = await app.download(() => button(page, 'Save a file').click());
        expect(JSON.parse(file.bytes), 'the file holds it').toEqual(model);
        await expect.poll(() => offer(app), 'nothing is lost now').toBe(OFFER);
        await line(app, 2); // and now something is again
        await button(page, 'Reload').click();
        await expect.poll(() => offer(app)).toContain(LOST);
        expect(seen).toEqual([]);
        await app.download(() => button(page, 'Save a file').click());
        await reloadedBy(page, () => button(page, 'Reload').click());
    });

test('“Reload all the same” gives the work up without a second question, and leaving asks as before when the reload did not come', async ({
    app,
    page,
}) => {
    await siteSays(page, list(NEWER));
    await app.open('?empty');
    await line(app, 4);
    await expect.poll(() => offer(app)).toBe(OFFER);
    await button(page, 'Reload').click();
    await expect.poll(() => offer(app)).toContain(LOST);
    const questions = [],
        seen = loads(page);
    page.on('dialog', (d) => {
        questions.push(d.type());
        d.dismiss();
    });
    await siteSays(page, 'no list');
    await button(page, 'Reload all the same').click();
    await expect.poll(() => app.status(), 'the work is not given up for nothing').toBe(UNREACHED);
    expect(seen).toEqual([]);
    await siteSays(page, list(NEWER));
    await reloadedBy(page, () => button(page, 'Reload all the same').click());
    expect(questions).toEqual([]);
    expect((await app.model()).edges, 'an empty model').toBe(0);
    page.removeAllListeners('dialog');
    await line(app, 4);
    expect(await asks(app)).toBe(true);
});

test('the notice says too when a model is lost that only Undo brings back', async ({ app, page }) => {
    await page.clock.install();
    await storeBox(app);
    for (const y of [4, 5]) {
        await app.command('new');
        await line(app, y);
        await app.idle();
    }
    expect((await kept(app)).previous.root.mesh.mesh.faces, 'the box is not the previous copy').toEqual([]);
    await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await button(page, 'Reload').click();
    await expect(page.locator('#notice-update')).toContainText('a model that only Undo or Redo brings back');
    expect(await offer(app)).toBe(`Update available. ${LOST_TO_UNDO}`);
    await app.choose('Close');
    for (let i = 0; i < 4; i++) await app.command('undo');
    await app.idle();
    expect((await app.model()).volume, 'and Undo brings it back').toBeCloseTo(72, 2);
});

test('while a file is being opened a reload waits for the user, and a question about it counts as answered with no', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because browsers report the worker that is not there
    const { path, placed } = frozen.find((f) => f.name === 'groups.json'),
        script = addressOf('runner-worker.js');
    await page.clock.install();
    const box = await storeBox(app);
    await siteSays(page, list(NEWER));
    await returnAfter(page, 10);
    await expect.poll(() => offer(app)).toBe(OFFER);
    await page.route(script, () => {}); // never arrives, so the file is being checked until the user cancels it
    const choose = async () => {
        const chooser = page.waitForEvent('filechooser');
        await page.click('[data-cmd="open"]');
        await (await chooser).setFiles(path);
    };
    const seen = loads(page);
    await choose();
    await page.clock.runFor(1000);
    await expect(page.locator('#notice-opening')).toContainText('is being checked before it opens');
    await button(page, 'Reload').click();
    await expect.poll(() => app.status()).toBe(OPENING);
    expect([await offer(app), seen]).toEqual([OFFER, []]);
    await app.choose('Cancel');

    await page.unroute(script);
    await page.route(script, (route) => route.fulfill({ status: 404, body: 'Not here' }));
    await choose();
    await expect(page.locator('#notice-opening')).toContainText('could not be checked first');
    await page.unroute(script); // the other build has its own
    await reloadedBy(page, () => button(page, 'Reload').click());
    expect(await app.contents(), 'the file was not opened').toEqual(box);
    await app.openFile(path);
    expect((await app.model()).groups).toHaveLength(placed);
});

test('a file whose check cannot begin makes the page ask for its build at once', async ({ page, address }) => {
    const app = new App(page, address); // as above
    await app.open();
    const asked = await siteSays(page, list(NEWER));
    await page.route(addressOf('runner-worker.js'), (route) => route.fulfill({ status: 404, body: 'Not here' }));
    const opened = openFile(app, await app.contents());
    await expect.poll(() => offer(app)).toBe(OFFER);
    expect(asked).toHaveLength(1);
    await app.choose('Open it all the same');
    await opened;
});

test('a build whose notice was closed is offered again when the check of a file cannot begin, because a reload repairs that', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // as above
    await siteSays(page, list(NEWER));
    await app.open();
    await expect.poll(() => offer(app)).toBe(OFFER);
    await app.choose('Close');
    await page.route(addressOf('runner-worker.js'), (route) => route.fulfill({ status: 404, body: 'Not here' }));
    const opened = openFile(app, await app.contents());
    await expect.poll(() => offer(app)).toBe(OFFER);
    await app.choose('Open it all the same');
    await opened;
});
