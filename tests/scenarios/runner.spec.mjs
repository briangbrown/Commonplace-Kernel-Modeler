// A document from outside is tried in a worker before it opens (D008-3), so that one which never comes to an end costs a
// click and not the tab. No file does that here: a stand-in takes the place of the worker's script.
// Time is never waited for: the clock of the page is moved on. drawn() of the test hook waits for the document too, so
// these scenarios use the pointer and the keyboard of the page themselves while one is tried.
import { fileNamed } from '../../build/names.mjs';
import { frozen } from '../fixtures/index.mjs';
import { addressOf, App, expect, started, test } from './app.mjs';
import { kept, line, storeBox, warning } from './stored.mjs';

const script = () => addressOf('runner-worker.js');
/** Stands in for the worker: it begins, says so many definitions are right, and goes on for ever. */
const endless = (passed = 0) => `onmessage = () => {
    console.log('tried');
    ${'postMessage({ problems: 0 });'.repeat(passed)}
    for (;;);
};
postMessage('ready');`;
/** Stands in for the worker: it begins, and then does nothing by itself. */
const idle = `onmessage = () => console.log('tried'); postMessage('ready');`;
const standIn = (page, body, options) =>
    page.context().route(script(), (route) => route.fulfill({ contentType: 'text/javascript', body }), options);
/** Stands in for the worker: it begins, and is then brought down by what it was given. */
const broken = `onmessage = () => {
    postMessage({ problems: 0 });
    throw new Error('Out of memory');
};
postMessage('ready');`;
const withoutStandIn = (page) => page.context().unroute(script());

const GROUPS = frozen.find((f) => f.name === 'groups.json'),
    PARTS = GROUPS.definitions.length;
/** Chooses the file with the Open button. */
async function choose({ page }) {
    const chooser = page.waitForEvent('filechooser');
    await page.click('[data-cmd="open"]');
    await (await chooser).setFiles(GROUPS.path);
}
/** A stand-in has got what it is to try. */
const trialBegins = (page) => page.waitForEvent('console', (m) => m.text() === 'tried');
/** Chooses the file, and waits until the trial has begun. */
async function tryFile(app) {
    const begun = trialBegins(app.page);
    await choose(app);
    await begun;
}
const button = ({ page }, name) => page.locator('#notices').getByRole('button', { name, exact: true });
const notice = ({ page }) => page.locator('#notice-opening');
/** Lets the worker load its script only once the returned function is called. */
async function holdWorker(page) {
    let release;
    const held = new Promise((done) => {
        release = done;
    });
    await page.context().route(script(), async (route) => {
        await held;
        await route.continue();
    });
    return release;
}
/** All that a document which does not open must leave alone. */
const held = async (app) => ({ model: await app.contents(), session: await app.session(), kept: await kept(app) });

test('while a file that never comes to an end is checked, the user goes on, and Cancel leaves the model and its stored copy with all that was done', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await storeBox(app);
    await standIn(page, endless(2));
    await tryFile(app);
    await page.clock.runFor(1000);
    await expect(notice(app)).toHaveText(
        `This file is being checked before it opens: 2 of ${PARTS} parts are done.Cancel`,
    );

    const { undo } = await app.session(),
        [a, b] = [await app.screenOf([1, 1, 3]), await app.screenOf([3, 2, 3])],
        steps = () => app.session().then((s) => s.undo);
    await page.keyboard.press('r');
    await page.mouse.click(a.x, a.y);
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.click(b.x, b.y);
    await expect.poll(steps, 'a rectangle is drawn').toBe(undo + 1);
    await page.keyboard.press('Control+z');
    await expect.poll(steps, 'and undone').toBe(undo);
    await page.keyboard.press('Control+y');
    await expect.poll(steps, 'and made again').toBe(undo + 1);
    const mine = await app.contents();
    expect((await app.model()).faces).toBe(7);
    await expect.poll(async () => (await kept(app)).stored, 'and stored').toEqual(mine);
    expect(page.workers(), 'the file is still being tried').toHaveLength(1);

    await button(app, 'Cancel').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => app.status()).toBe('This file was not opened, because you canceled it.');
    await expect(notice(app)).toHaveCount(0);
    await expect.poll(() => page.workers(), 'the worker is gone').toHaveLength(0);
    await app.idle();
    expect([await app.contents(), (await kept(app)).stored, await steps()]).toEqual([mine, mine, undo + 1]);
    await withoutStandIn(page);
    await app.openFile(GROUPS.path);
    expect((await app.model()).groups, 'the next file opens').toHaveLength(GROUPS.placed);
});

test('a file that makes no progress for 30 seconds is given up, changes nothing, and can be given more time', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await storeBox(app);
    const { session, ...before } = await held(app);
    await standIn(page, endless());
    await tryFile(app);
    await page.clock.runFor(28_000);
    await expect(button(app, 'Cancel')).toBeVisible();
    await page.clock.runFor(2000);
    await expect(notice(app)).toContainText('This file was not opened: checking it made no progress for 30 seconds.');
    await expect.poll(() => page.workers(), 'the worker is gone').toHaveLength(0);
    expect(await held(app)).toEqual({ session, ...before });

    const again = trialBegins(page);
    await button(app, 'Try for 5 minutes').click();
    await again;
    await page.clock.runFor(298_000);
    await expect(button(app, 'Cancel')).toBeVisible();
    await page.clock.runFor(2000);
    await expect.poll(() => app.status()).toBe('This file was not opened: checking it made no progress for too long.');
    await expect(notice(app)).toHaveCount(0);
    await app.idle();
    expect(await held(app)).toEqual({ session: { ...session, status: expect.anything() }, ...before });
});

test('each part that is done begins the 30 seconds anew', async ({ app, page }) => {
    await page.clock.install();
    await app.open();
    await standIn(page, idle);
    await tryFile(app);
    const [worker] = page.workers();
    for (let done = 0; done < PARTS - 1; done++) {
        await page.clock.runFor(20_000);
        await expect(notice(app)).toContainText(`${done} of ${PARTS} parts are done`);
        await worker.evaluate(() => postMessage({ problems: 0 }));
        await page.clock.runFor(1000);
        await expect(notice(app)).toContainText(`${done + 1} of ${PARTS} parts are done`);
    }
    await button(app, 'Cancel').click();
    await expect(notice(app)).toHaveCount(0);
});

test('edits made while a file is checked are kept: the file opens after them as one step, and undo leads back', async ({
    app,
    page,
}) => {
    await storeBox(app);
    const release = await holdWorker(page),
        asked = page.waitForRequest(script());
    await choose(app);
    await asked;
    await page.evaluate(
        (points) => plumbline.run('line', { points }),
        [
            [0, 2, 0],
            [1, 2, 0],
        ],
    );
    const mine = await app.contents();
    release();
    await app.drawn();
    expect(await app.status()).toBe('Opened.');
    expect((await app.model()).groups).toHaveLength(GROUPS.placed);
    await app.idle();
    expect((await kept(app)).previous, 'the model with the line is the previous copy').toEqual(mine);
    await app.press('Control+z');
    expect(await app.contents()).toEqual(mine);
});

for (const how of ['Cancel', 'silence'])
    test(`a stored model that never comes to an end is ended by ${how}: an empty model opens, and the stored one is left as it is`, async ({
        app,
        page,
        address,
    }) => {
        await page.clock.install();
        const box = await storeBox(app),
            { stored, meta } = await kept(app);
        await standIn(page, endless());
        const begun = trialBegins(page);
        await page.goto(address);
        await begun;
        await page.clock.runFor(1000);
        await expect(notice(app)).toHaveText('Your last model is being checked before it opens.Cancel');
        await expect(page.locator('#loading')).toHaveText('Opening your last model…');
        await expect(page.locator('#top[inert]'), 'there is nothing yet for New to replace').toHaveCount(1);
        if (how === 'Cancel') await button(app, 'Cancel').click();
        else {
            await page.clock.runFor(29_000);
            await button(app, 'Do not open it').click();
        }
        await started(page);
        await expect(page.locator('#top[inert]')).toHaveCount(0);
        expect(await app.status()).toBe(
            `Your last model was not opened: ${how === 'Cancel' ? 'you canceled it' : 'checking it made no progress for too long'}. Reload the page to try again.`,
        );
        expect(await app.model()).toMatchObject({ faces: 0, groups: [] });
        expect(await warning(app)).toMatch(
            /^This tab is not saved automatically: .*\[Download it\] \[Start a new model\]$/,
        );
        await app.box(2, 2, 2);
        await app.idle();
        expect(await kept(app)).toMatchObject({ stored, meta });

        await withoutStandIn(page);
        await app.open('');
        expect(await app.contents(), 'the next visit opens it').toEqual(box);
    });

test('where no worker can begin, the user is asked before the page reads a file or the stored model', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because the browser reports the script that is not there
    const box = await storeBox(app),
        before = await held(app);
    await page.context().route(script(), (route) => route.fulfill({ status: 404, body: 'Not here' }));
    await choose(app);
    await expect(notice(app)).toContainText('This file could not be checked first.');
    expect(await held(app)).toEqual(before);
    await button(app, 'Do not open it').click();
    await app.drawn();
    expect((await app.session()).status.text).toBe('This file was not opened, because it could not be checked first.');
    expect({ ...(await held(app)), session: null }).toEqual({ ...before, session: null });

    for (const [stored, yes] of [
        [box, 'Open it all the same'],
        [box, 'Do not open it'],
    ]) {
        await page.goto(address);
        await expect(notice(app)).toContainText('Your last model could not be checked first.');
        await button(app, yes).click();
        await started(page);
        expect((await app.model()).faces).toBe(yes === 'Do not open it' ? 0 : 6);
        expect((await kept(app)).stored).toEqual(stored);
    }
    await choose(app);
    await button(app, 'Open it all the same').click();
    await app.drawn();
    expect((await app.model()).groups).toHaveLength(GROUPS.placed);
});

test('a worker that breaks down over a file refuses it, and does not offer to open it in the page', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because the browser reports the error of the worker
    await storeBox(app);
    const before = await held(app);
    await standIn(page, broken);
    await choose(app);
    await expect
        .poll(() => app.status())
        .toBe('This file was not opened, because checking it failed. Try another copy of it.');
    await app.drawn();
    await expect(notice(app)).toHaveCount(0);
    expect({ ...(await held(app)), session: null }).toEqual({ ...before, session: null });
});

test('a file chosen while another is checked does not wait behind a question about that one', async ({ app, page }) => {
    await page.clock.install();
    await app.open();
    // For the first file only. Taking it away later would wait for a worker that never ends: from Chromium 161 on it does.
    await standIn(page, endless(), { times: 1 });
    await tryFile(app);
    await choose(app);
    await page.clock.runFor(30_000);
    await expect.poll(() => app.status()).toBe('Opened.');
    await expect(notice(app)).toHaveCount(0);
    expect((await app.model()).groups).toHaveLength(GROUPS.placed);
});

test('a file chosen while a question about another is open does not wait for the answer', async ({ page, address }) => {
    const app = new App(page, address); // as above
    await app.open();
    await page.context().route(script(), (route) => route.fulfill({ status: 404, body: 'Not here' }));
    await choose(app);
    await expect(notice(app)).toBeVisible();
    await withoutStandIn(page);
    await app.openFile(GROUPS.path);
    expect(await app.status()).toBe('Opened.');
    await expect(notice(app)).toHaveCount(0);
});

test('a change made just before a file is opened is stored before the file is checked', async ({ app, page }) => {
    const noon = new Date('2027-01-01T12:00:00Z').getTime();
    await page.clock.install({ time: noon });
    const box = await storeBox(app);
    await standIn(page, endless());
    await page.clock.pauseAt(noon + 3_600_000); // the timer of the autosave does not end by itself
    await page.evaluate(
        (points) => plumbline.run('line', { points }),
        [
            [0, 2, 0],
            [1, 2, 0],
        ],
    );
    const mine = await app.contents();
    expect((await kept(app)).stored, 'not stored yet').toEqual(box);
    await tryFile(app);
    expect(page.workers(), 'the file is being tried').toHaveLength(1);
    expect((await kept(app)).stored).toEqual(mine);
    await page.clock.runFor(1000);
    await button(app, 'Cancel').click();
    await page.clock.resume();
});

test('Restore the previous model can be canceled: the open model stays, and the previous one is kept', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await storeBox(app);
    await app.command('new');
    await app.reload();
    const { session, ...before } = await held(app),
        begun = trialBegins(page);
    await standIn(page, endless());
    await button(app, 'Restore the previous model').click();
    await begun;
    await page.clock.runFor(1000);
    await expect(notice(app)).toHaveText('The previous model is being checked before it opens.Cancel');
    await button(app, 'Cancel').click();
    await expect(page.locator('#notice-previous')).toContainText(
        'The previous model was not opened: you canceled it. Reload the page to try again. It was left as it is.',
    );
    expect(await held(app)).toMatchObject({ ...before, session: { save: 'saved', undo: session.undo } });
    await withoutStandIn(page);
    await app.open('');
    await app.choose('Restore the previous model');
    expect((await app.model()).faces, 'the box is back').toBe(6);
});

test('Restore the previous model can be canceled beside a stored model that was not opened, and then does not tell the user to reload', async ({
    app,
    page,
    address,
}) => {
    await page.clock.install();
    await storeBox(app);
    await app.command('new');
    await app.idle();
    const before = await kept(app);
    await standIn(page, endless());
    for (const begin of [() => page.goto(address), () => button(app, 'Restore the previous model').click()]) {
        const begun = trialBegins(page);
        await begin();
        await begun;
        await page.clock.runFor(1000);
        await button(app, 'Cancel').click();
        await started(page);
    }
    await expect(page.locator('#notice-previous')).toContainText(
        'The previous model was not opened: you canceled it. It was left as it is.',
    );
    expect(await warning(app), 'it can be chosen again').toContain('[Restore the previous model]');
    expect([(await app.session()).save, await kept(app)]).toEqual(['unreadable', before]);
});

test('Load the other can be canceled and chosen again: this tab keeps its model, which is stored nowhere, and is not told to reload', async ({
    app,
    page,
}) => {
    await page.clock.install();
    await storeBox(app);
    const other = await app.another();
    await other.open('');
    await line(other);
    await other.idle();
    await line(app, 8);
    await app.idle();
    const { session, ...before } = await held(app),
        begun = trialBegins(page);
    expect(session.save).toBe('paused');
    await standIn(page, endless());
    await button(app, 'Load the other').click();
    await begun;
    await page.clock.runFor(1000);
    await expect(notice(app)).toHaveText('The other model is being checked before it opens.Cancel');
    await button(app, 'Cancel').click();
    await expect
        .poll(() => app.status())
        .toBe('The other model was not opened: you canceled it. Choose Load the other to try again.');
    expect(await held(app)).toMatchObject({ ...before, session: { save: 'paused', undo: session.undo } });
    await withoutStandIn(page);
    await app.choose('Load the other');
    expect([await app.contents(), (await app.session()).save]).toEqual([before.kept.stored, 'saved']);
});

test('a tab says so at once when another stored a newer model while it checked the stored one at its start', async ({
    app,
}) => {
    await storeBox(app);
    const other = await app.another(),
        release = await holdWorker(app.page),
        asked = other.page.waitForRequest(script()),
        opened = other.open('');
    await asked;
    await line(app);
    await app.idle();
    release();
    await opened;
    expect((await other.session()).save).toBe('paused');
    expect(await warning(other)).toMatch(
        /another tab has changed the stored model\. \[Save a file\] \[Keep this copy\] \[Load the other\]$/,
    );
    expect((await kept(app)).stored, 'the newer model').toEqual(await app.contents());
});

test('the worker that tries a file may fetch nothing, not even from this site, where the page may', async ({
    page,
    address,
    root,
    violations,
}) => {
    await page.goto(address);
    await started(page);
    const begun = page.waitForEvent('worker');
    // Firefox's page crashes when the test tool asks a worker something that still loads its modules, so wait for "ready".
    await page.evaluate(
        (url) =>
            new Promise((ready) => {
                new Worker(url, { type: 'module' }).onmessage = () => ready(undefined);
            }),
        address + fileNamed(root, 'runner-worker.js'),
    );
    const reach = () =>
        fetch('/build.json').then(
            () => 'reached',
            () => 'refused',
        );
    expect([await page.evaluate(reach), await (await begun).evaluate(reach)]).toEqual(['reached', 'refused']);
    violations.length = 0; // a scenario that leaves one here fails
});
