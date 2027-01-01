// What the strict reader (D011) means to a user: earlier files open, and a refused one costs nothing.
// tests/reader.test.mjs tests the reader itself.
import { readFileSync } from 'node:fs';
import { documentOf, frozen, oversized, refused } from '../fixtures/index.mjs';
import { expect, FT, test } from './app.mjs';

const KEY = 'plumbline.autosave.v1';
const stored = (app) => app.page.evaluate((key) => localStorage.getItem(key), KEY);
/** Opens Plumbline as a returning user whose stored model is `text`. */
async function returning(app, text) {
    // before the page starts, and once: a page stores its own model as it closes
    await app.page.addInitScript(
        ([key, t]) => {
            if (!sessionStorage.stored) {
                sessionStorage.stored = 'yes';
                localStorage.setItem(key, t);
            }
        },
        [KEY, text],
    );
    await app.open('');
}
const units = (app) =>
    app.page.evaluate(() => /** @type {HTMLSelectElement} */ (document.querySelector('#units')).value);

/** What a user has now: the model, the undo list and the stored copy. */
async function held(app) {
    await app.idle();
    const { undo, redo } = await app.session();
    return { model: await app.contents(), undo, redo, units: await units(app), stored: await stored(app) };
}
/** The open document as a fixture's manifest describes it. */
async function described(app) {
    const { definitions, instances } = await app.page.evaluate(() => plumbline.read());
    return {
        units: await units(app),
        placed: instances.length,
        definitions: definitions.map(({ id, name, counts, volume }) => ({
            id,
            name,
            ...counts,
            volume: volume?.toFixed(9),
        })),
    };
}
const recorded = ({ units, placed, definitions }) => ({
    units,
    placed,
    definitions: definitions.map(({ paint, ...d }) => ({ ...d, volume: d.volume?.toFixed(9) })),
});

/** What the user is told of a file's notices. Paint for a face that is gone was never seen, so nobody is told of it. */
const told = ({ notices }) => (notices.includes('file.name-cut') ? ' A name longer than 256 characters was cut.' : '');

for (const file of frozen)
    test(`${file.name}, saved by an earlier release, opens with all it held`, async ({ app }) => {
        await app.open();
        await app.openFile(file.path);
        expect((await app.session()).status).toEqual({ text: `Opened.${told(file)}`, error: false });
        expect(await described(app)).toEqual(recorded(file));
    });

test('an edit and two files that start at once are done in that order, and undo goes back through all three', async ({
    app,
}) => {
    await app.open();
    await app.box(4, 4, 3);
    await app.page.evaluate(
        ([points, ...files]) => {
            plumbline.run('line', { points });
            const input = /** @type {HTMLInputElement} */ (document.querySelector('#file'));
            for (const parts of files) {
                const chosen = new DataTransfer();
                chosen.items.add(new File(parts, 'model.json'));
                input.files = chosen.files;
                input.dispatchEvent(new Event('change'));
            }
        },
        [
            [
                [0, 0, 0],
                [0, 0, -1],
            ],
            [documentOf(1, 3), ' '.repeat(2e7)],
            [documentOf(1, 1)],
        ],
    ); // the first takes longer to read
    await expect.poll(async () => (await app.session()).undo).toBe(5);
    const { edges, groups } = await app.model(),
        seen = [[edges, groups.length]];
    for (let i = 0; i < 3; i++) {
        await app.press('Control+z');
        const m = await app.model();
        seen.push([m.edges, m.groups.length]);
    }
    expect(seen, 'edges and groups: the second file, the first, the box and the line, the box').toEqual([
        [0, 1],
        [0, 3],
        [13, 0],
        [12, 0],
    ]);
});

/** A box in a group, `x` meters out along the red axis, and there a tool that is ready to take a length along it. */
async function farGroup(app, x, tool) {
    await app.box(4, 4, 3);
    await app.press('Control+a', 'g');
    await app.openFar(x);
    await app.press('Control+a', tool);
    await app.click([x / FT, 0, 0]);
    await app.press('ArrowRight');
}
const TOO_FAR = {
    text: 'That reaches more than 1,000,000 km from the origin. A model that large could not be opened again.',
    error: true,
};

test('a length that no saved model can hold is refused, and changes nothing', async ({ app }) => {
    await app.open('');
    await app.command('new');
    await farGroup(app, 999_995_000, 'l');
    const before = await app.contents();
    for (const tool of ['l', 'm']) {
        await app.press(tool);
        await app.click([999_995_000 / FT, 0, 0]);
        await app.press('ArrowRight');
        await app.type('10000m');
        expect((await app.session()).status, tool).toEqual(TOO_FAR);
        expect(await app.contents(), tool).toEqual(before);
    }
});

test('a model made at the very limit of a saved model comes back', async ({ app }) => {
    await app.open('');
    await app.command('new');
    await farGroup(app, 999_989_999, 'm');
    await app.type('10000m');
    const before = await app.contents();
    expect(before.insts[0].matrix[12]).toBe(999_999_999);
    await app.command('g-explode'); // its far side would pass the limit
    expect((await app.session()).status).toEqual(TOO_FAR);
    await app.reload();
    expect(await app.status()).toBe('Restored your last model.');
    expect(await app.contents()).toEqual(before);
});

test('a refused file says why, and leaves the model, the undo list and the stored copy alone', async ({ app }) => {
    test.setTimeout(150_000); // every refusal fixture, some of them large
    await app.open(''); // the plain address, where the model is stored
    await app.command('new');
    await app.box(4, 4, 3);
    await app.press('Control+z');
    const before = await held(app),
        large = oversized();
    try {
        for (const { name, path } of [...refused, ...large]) {
            await app.press('ArrowRight'); // puts another message in place of the last refusal
            await app.openFile(path);
            expect((await app.session()).status, name).toMatchObject({
                text: expect.stringMatching(/^(This file|This is not|A newer|The geometry)/),
                error: true,
            });
            expect(await held(app), name).toEqual(before);
        }
    } finally {
        large.remove();
    }
    expect(before.undo + before.redo, 'there was something to lose').toBeGreaterThan(1);
    expect(before.stored).not.toBeNull();
});

for (const name of ['millimeters.json', 'long-name.json', 'stale-paint.json'])
    test(`a stored model (${name}) comes back with its units, and says what was changed`, async ({ app }) => {
        const file = frozen.find((f) => f.name === name);
        await returning(app, readFileSync(file.path, 'utf8'));
        expect((await app.session()).status).toEqual({ text: `Restored your last model.${told(file)}`, error: false });
        expect(await described(app)).toEqual(recorded(file));
    });

for (const [name, why] of [
    ['version-2.json', 'a newer Plumbline saved it. Reload the page to get the newest one.'],
    ['cut-off.json', 'it is damaged.'],
    ['missing-corner.json', 'it is damaged.'],
])
    test(`a stored model that is refused (${name}) stays stored, and the tab goes on saying that it is not saved`, async ({
        app,
    }) => {
        const text = readFileSync(refused.find((f) => f.name === name).path, 'utf8'),
            unsaved = app.page.locator('#notice-saving');
        const notSaved =
            /^This tab is not saved automatically: your stored model could not be opened, and was left as it is\..*Download it/;
        await returning(app, text);
        expect((await app.session()).status).toEqual({ text: `Your last model was not opened: ${why}`, error: true });
        expect(await app.model()).toMatchObject({ faces: 0, edges: 0, groups: [] });
        await app.box(2, 2, 2);
        for (const next of [
            () => app.press('Space'),
            () => app.openFile(frozen.find((f) => f.name === 'groups.json').path),
            () => app.command('new'),
        ]) {
            await next();
            await expect(unsaved).toHaveText(notSaved);
        }
        for (const width of [1360, 600]) {
            await app.page.setViewportSize({ width, height: 860 });
            await expect(unsaved, `seen in a window ${width} pixels wide`).toBeInViewport({ ratio: 1 });
        }
        await app.reload();
        expect(await stored(app), 'neither new work nor leaving the page replaces it').toBe(text);
        await expect(unsaved).toHaveText(notSaved);
    });

test('a tab that is saved does not say otherwise', async ({ app }) => {
    await app.open('');
    await app.box(2, 2, 2);
    await app.reload();
    expect(await app.notices()).toEqual(['Restored your last model, saved less than a minute ago. [Close]']);
});

test("Plumbline opens a file without breaking a rule of the site's security policy", async ({ app }) => {
    await app.page.addInitScript(() => {
        window.broken = [];
        document.addEventListener('securitypolicyviolation', (e) =>
            window.broken.push(`${e.violatedDirective} ${e.blockedURI}`),
        );
    });
    await app.open();
    await app.openFile(frozen.find((f) => f.name === 'groups.json').path);
    expect(await app.page.evaluate(() => window.broken)).toEqual([]);
});
