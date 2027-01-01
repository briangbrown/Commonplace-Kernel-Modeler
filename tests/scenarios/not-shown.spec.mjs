// A model that reads well and cannot be shown (D001-4). Wherever it comes from, it never takes the place of one that can,
// it stays where it is kept, and the page offers it as a file.
// Nothing in a file does that here: a stand-in for a part of the browser fails on the model named below.
import { App, expect, FT, test } from './app.mjs';
import { kept, line, openFile, storeBox, storedText, warning } from './stored.mjs';

const NAME = 'Not to be shown',
    HEIGHT = Math.fround(5.5 * FT); // the height of its box, a length that no other model here has
const BAR = {
    other: 'another tab has changed the stored model. [Save a file] [Keep this copy] [Load the other]',
    unread: 'your stored model could not be opened, and was left as it is.',
};
/**
 * Breaks a part of the browser for that model, as an init script or in an open page, until it hears `repaired`.
 * `memory` is `geometry` that then fails for every other model as well.
 */
function failOn([stage, name, height]) {
    let met = false;
    const fail = () => {
            throw new Error(`no ${stage}`);
        },
        holds = (numbers) => numbers instanceof Float32Array && numbers.includes(height);
    if (stage === 'geometry' || stage === 'memory') {
        const { set } = Float32Array.prototype;
        Float32Array.prototype.set = function (from, at) {
            met ||= stage === 'memory' && holds(from);
            if (holds(from) || (met && from instanceof Float32Array)) fail();
            set.call(this, from, at);
        };
        addEventListener('repaired', () => (Float32Array.prototype.set = set));
    } else if (stage === 'panel') {
        const { set, get } = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
        const define = (set) => Object.defineProperty(Node.prototype, 'textContent', { configurable: true, get, set });
        define(function (text) {
            if (text === name) fail();
            set.call(this, text);
        });
        addEventListener('repaired', () => define(set));
    } else if (stage === 'shadow') {
        const { prototype } = WebGL2RenderingContext,
            { bufferData, drawArrays } = prototype;
        prototype.bufferData = function (kind, data, ...rest) {
            met ||= holds(data);
            bufferData.call(this, kind, data, ...rest);
        };
        // the first picture of the model draws its shadow first, and not to the page
        prototype.drawArrays = function (...args) {
            if (met && this.getParameter(this.FRAMEBUFFER_BINDING)) {
                met = false;
                fail();
            }
            drawArrays.apply(this, args);
        };
        addEventListener('repaired', () => Object.assign(prototype, { bufferData, drawArrays }));
    } else {
        const { prototype } = WebGL2RenderingContext,
            { bufferData } = prototype;
        prototype.bufferData = function (kind, data, ...rest) {
            if (holds(data)) fail();
            bufferData.call(this, kind, data, ...rest);
        };
        addEventListener('repaired', () => (prototype.bufferData = bufferData));
    }
}
const breakNow = (app, stage) => app.page.evaluate(failOn, [stage, NAME, HEIGHT]);
const repair = (app) => app.page.evaluate(() => dispatchEvent(new Event('repaired')));

/** Set-up: a model that is one group, a box 5' 6" high. The file is in meters. */
async function makeModel(app) {
    await app.box(4, 4, 5.5);
    await app.press('Control+a', 'g');
    const { defs, ...rest } = await app.contents();
    return { ...rest, units: 'm', defs: [{ ...defs[0], name: NAME }] };
}
/** All that an Open must leave alone. */
async function held(app) {
    await app.idle();
    const { status, ...session } = await app.session();
    return {
        model: await app.contents(),
        session,
        kept: await kept(app),
        units: await app.page.locator('#units').inputValue(),
    };
}
/** The view as the user sees it, from the side that `view` names. */
async function picture(app, view = null) {
    if (view) await app.view(view);
    await app.page.mouse.move(0, 0);
    return app.screen(await app.page.locator('#view').boundingBox());
}

for (const stage of ['geometry', 'panel', 'shadow', 'picture'])
    test(`a file whose model cannot be shown (${stage}) leaves the model, undo, redo, units, selection, view and storage as they were`, async ({
        page,
        address,
        violations,
    }) => {
        const app = new App(page, address, violations); // not the fixture, because this page must report errors
        await app.open('');
        await app.command('new');
        const file = await makeModel(app);
        await storeBox(app);
        await line(app);
        await line(app, 7);
        await app.press('Control+z');
        await app.click([3, 0, 2]);
        await app.press('Control+a');
        const turned = await picture(app, 'top'),
            seen = await picture(app, 'iso'),
            before = await held(app);
        expect([before.session.undo, before.session.redo], 'there is something to lose').toEqual([4, 1]);
        expect(before.session.selection.edges).toHaveLength(13);
        await breakNow(app, stage);

        await app.openFile({
            name: 'model.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(file)),
        });
        expect((await app.session()).status).toEqual({
            text: 'This file was not opened: it could not be shown.',
            error: true,
        });
        expect(await held(app)).toEqual(before);
        expect(await app.notices(), 'and no part of it is missing').toEqual([]);
        expect((await picture(app)).equals(seen), 'the view is as it was').toBe(true);
        expect((await picture(app, 'top')).equals(turned), 'and follows the camera').toBe(true);

        await app.press('Control+y');
        expect((await app.model()).edges, 'redo goes on from there').toBe(14);
        await repair(app);
        await openFile(app, file);
        expect(
            (await app.model()).groups.map((g) => g.name),
            'the same file opens when it can be shown',
        ).toEqual([NAME]);
    });

test('a file that is refused while nothing more can be drawn leaves the open model in the view', async ({
    page,
    address,
    violations,
}) => {
    const app = new App(page, address, violations);
    await app.open('');
    await app.command('new');
    const file = await makeModel(app);
    await storeBox(app);
    const seen = await picture(app);
    await breakNow(app, 'memory');
    await app.openFile({
        name: 'model.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
    });
    expect(await app.status()).toBe('This file was not opened: it could not be shown.');
    expect(await app.notices(), 'and no part of it is missing').toEqual([]);
    expect((await picture(app)).equals(seen), 'the view is as it was').toBe(true);
});

for (const stage of ['geometry', 'panel', 'shadow', 'picture'])
    test(`a stored model that cannot be shown (${stage}) stays stored at every visit, and can be downloaded`, async ({
        page,
        address,
        violations,
    }) => {
        const app = new App(page, address, violations);
        await app.open('');
        await app.command('new');
        const file = await makeModel(app);
        await app.command('new');
        await openFile(app, file);
        await app.idle();
        const stored = await storedText(app);
        await page.addInitScript(failOn, [stage, NAME, HEIGHT]);
        for (const visit of ['the first visit', 'the next one']) {
            await app.open('');
            expect((await app.session()).status, visit).toEqual({
                text: 'Your last model was not opened: it could not be shown.',
                error: true,
            });
            expect(await app.model()).toMatchObject({ faces: 0, edges: 0, groups: [] });
            expect(await app.notices()).toEqual([
                `This tab is not saved automatically: ${BAR.unread} [Download it] [Restore the previous model] [Start a new model]`,
            ]);
            await app.box(2, 2, 2);
            const seen = await picture(app);
            expect((await picture(app, 'top')).equals(seen), 'new work is seen').toBe(false);
            await app.idle();
            expect((await storedText(app)) === stored, 'neither new work nor leaving replaces it').toBe(true);
        }
        const copy = await app.download(() => app.choose('Download it'));
        expect(copy.bytes.toString() === stored, 'the file is the stored text').toBe(true);
        await repair(app);
        await app.openFile(copy.path);
        expect((await app.model()).groups.map((g) => g.name)).toEqual([NAME]);
    });

test('a stored model that cannot be shown can be erased, and a tab that shows none stays as it is when another tab erases', async ({
    page,
    address,
    violations,
}) => {
    const app = new App(page, address, violations);
    await app.open('');
    await app.command('new');
    await openFile(app, await makeModel(app));
    await app.idle();
    await page.addInitScript(failOn, ['geometry', NAME, HEIGHT]);
    await app.open('');
    await app.box(2, 2, 2);
    const mine = await app.contents(),
        other = await app.another();
    await other.page.addInitScript(failOn, ['geometry', NAME, HEIGHT]);
    await other.open('');
    await other.command('erase-data');
    await other.choose('Erase…');
    expect((await other.notices()).at(-1)).toMatch(/only here: the stored model and the previous copy\./);
    await other.choose('Erase this browser’s data');
    await expect
        .poll(() => warning(app))
        .toMatch(/the stored model was removed from this browser\. \[Save a file\] \[Keep/);
    await app.idle();
    expect([await app.contents(), await storedText(app)], 'the open model stays, and nothing is stored').toEqual([
        mine,
        null,
    ]);
    await app.choose('Keep this model here');
    expect((await kept(app)).stored).toEqual(mine);
});

test('a previous model that cannot be shown stays in storage, and is offered as a file', async ({
    page,
    address,
    violations,
}) => {
    const app = new App(page, address, violations);
    await app.open('');
    await app.command('new');
    await openFile(app, await makeModel(app));
    await app.idle();
    const text = await storedText(app);
    await app.command('new');
    await app.box(2, 2, 2);
    await app.reload();
    await breakNow(app, 'geometry');
    const before = await held(app);
    await app.choose('Restore the previous model');
    expect(await held(app)).toEqual(before);
    expect(await app.notices()).toEqual([
        'The previous model was not opened: it could not be shown. It was left as it is. [Download it] [Close]',
    ]);
    const copy = await app.download(() => app.choose('Download it'));
    expect(copy.bytes.toString() === text, 'the file is the kept text').toBe(true);
});

test('a model of another tab that cannot be shown here changes nothing, and is offered as a file', async ({
    page,
    address,
    violations,
}) => {
    const app = new App(page, address, violations),
        box = await storeBox(app),
        other = await app.another();
    await other.open('');
    await other.command('new');
    await openFile(other, await makeModel(other));
    await other.idle();
    await expect.poll(() => warning(app)).toContain(BAR.other);
    await breakNow(app, 'geometry');
    await app.choose('Load the other');
    await expect
        .poll(() => warning(app))
        .toBe(`This tab is not saved automatically: ${BAR.unread} [Save a file] [Keep this model here] [Download it]`);
    expect(await app.status()).toBe('The other model was not opened: it could not be shown.');
    expect(await app.contents()).toEqual(box);
    expect((await kept(app)).stored).toEqual(await other.contents());
});
