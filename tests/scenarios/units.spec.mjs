// Lengths as they are typed and shown, and the unit setting.
import { expect, FT, test } from './app.mjs';
import { kept, openFile } from './stored.mjs';

const IN = 1 / 12;
/** Draws lines end to end along the red axis with typed lengths, and answers how far each took the model, in feet. */
async function typedLengths(app, list) {
    await app.press('l');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([1, 0, 0]);
    const out = [];
    let units = 'ftin',
        end = 0;
    for (const [text, unit = 'ftin'] of list) {
        if (unit !== units) {
            await app.page.selectOption('#units', unit);
            units = unit;
        }
        await app.type(text);
        const { box } = await app.model(),
            next = Math.abs(box[0]) > Math.abs(box[3]) ? box[0] : box[3];
        out.push(next - end);
        end = next;
    }
    return out;
}

test(`lengths parse: 12'6", 5' 3 1/2", bare numbers, 2.4m, 300mm`, async ({ app }) => {
    await app.open();
    /** @type {[string, number, string?][]} */
    const cases = [
        [`12'6"`, 12.5],
        [`5' 3 1/2"`, 5 + 3.5 * IN],
        ['8', 8 * IN],
        ['2.4m', 2.4 / FT],
        ['300mm', 0.3 / FT],
        ['30 cm', 0.3 / FT], // the letters of a unit are keys of tools too
        ['2ft', 2],
        ['8', 8 / FT, 'm'],
        ['8', 0.008 / FT, 'mm'],
        ['1/2"', 0.5 * IN],
        [`1'6"`, 1.5],
        ['12/16', 0.75 * IN],
    ];
    const lengths = await typedLengths(
        app,
        cases.map(([text, , unit]) => [text, unit]),
    );
    cases.forEach(([text, long, unit = 'ftin'], i) => expect(lengths[i], `${text} in ${unit}`).toBeCloseTo(long, 9));
});

test(`a negative length goes the other way`, async ({ app }) => {
    await app.open();
    const lengths = await typedLengths(app, [[`-6"`], [`-1' 6"`], ['-2.4', 'm']]);
    [-0.5, -1.5, -2.4 / FT].forEach((long, i) => expect(lengths[i]).toBeCloseTo(long, 9));
});

test(`a negative length goes the other way: −1' takes the 3' box to 2'`, async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.nudge(0, -40);
    await app.type(`-1'`);
    expect((await app.model()).volume).toBeCloseTo(48, 2);
});

/** Begins a rectangle at the origin and aims it along red and green. */
async function beginRectangle(app, units) {
    await app.page.selectOption('#units', units);
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([6, 4, 0]);
}
/** The two sides of the one rectangle in the model, in meters. */
const sides = async (app) => (await app.model()).box.slice(3, 5).map((c) => +(c * FT).toFixed(6));
/** Presses Enter on a text that is refused: nothing is drawn, and the text stays in the marked box until Escape. */
async function staysInTheBox(app, text, message) {
    const box = app.page.locator('#vcb');
    await app.type(text);
    await expect(box).toHaveText(text);
    await expect(box).toHaveClass('typing refused');
    expect(await app.session()).toMatchObject({ tool: 'rect', undo: 0, status: { text: message, error: true } });
    expect((await app.model()).edges).toBe(0);
    await app.press('Escape');
    await expect(box).not.toHaveClass(/refused/);
}

test('in Rectangle, 2,4;3,5 draws 2.4 by 3.5 m, and 3,5,2 and 1,5m draw nothing and stay in the box', async ({
    app,
}) => {
    await app.open();
    await beginRectangle(app, 'm');
    await staysInTheBox(app, '3,5,2', '“3,5,2” has more than two sizes. Type, for example, 2.4x3.5.');
    await staysInTheBox(
        app,
        '1,5m',
        'In “1,5m” only one of two sizes has a unit. Type 1.5m for one size, or 2.4x3.5 for two.',
    );
    await app.type('2,4;3,5');
    expect(await sides(app)).toEqual([2.4, 3.5]);
});

test('8,10 draws 8 by 10 m when the language of the browser writes a decimal point', async ({ app }) => {
    await app.open();
    await beginRectangle(app, 'm');
    await app.type('8,10');
    expect(await sides(app)).toEqual([8, 10]);
});

test('x10 leaves the first side to the pointer', async ({ app }) => {
    await app.open();
    await beginRectangle(app, 'm');
    await app.type('x10');
    const [first, second] = await sides(app);
    expect(second).toBe(10);
    // as exact as the pointer, which Firefox and WebKit place on whole pixels: half of one is about 2 cm here
    expect(Math.abs(first - 6 * FT)).toBeLessThan(0.05);
});

test.describe('with a German browser language', () => {
    test.use({ locale: 'de-DE' });
    test('8,10 draws nothing and stays in the box, and 8;10 draws 8 by 10 m', async ({ app }) => {
        await app.open();
        await beginRectangle(app, 'm');
        await staysInTheBox(app, '8,10', '“8,10” has two meanings. Type 8;10 for two sizes, or 8.10 for one.');
        await app.type('8;10');
        expect(await sides(app)).toEqual([8, 10]);
    });
});

test('a refused text can be corrected in the box: 1/2 in meters, and then the mark of inches', async ({
    app,
    page,
}) => {
    await app.open();
    await page.selectOption('#units', 'm');
    await app.press('l');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([1, 0, 0]);
    await app.type('1/2');
    expect(await app.status()).toMatch(/needs a unit/);
    await page.keyboard.type('"');
    await expect(page.locator('#vcb'), 'no longer marked').toHaveClass('typing');
    await app.press('Enter');
    expect((await app.model()).box[3]).toBeCloseTo(0.5 * IN, 9);
});

test('lengths format in each unit', async ({ app, page }) => {
    await app.open();
    const shown = [];
    for (const [text, unit] of [
        [`12' 6 1/2"`, 'ftin'],
        ['2.4m', 'm'],
        ['300mm', 'mm'],
    ]) {
        await app.command('new');
        await app.press('l');
        await app.click([0, 0, 0]);
        await app.hover([1, 0, 0]);
        await app.type(text);
        await app.press('Escape', 'Control+a');
        await page.selectOption('#units', unit);
        shown.push((await app.info()).match(/^Edge\|Length(.*?)Faces/)[1]);
    }
    expect(shown).toEqual([`12' 6 1/2"`, '2.400 m', '300 mm']);
});

test('units switch to meters', async ({ app, page }) => {
    await app.open('?sample');
    await page.selectOption('#units', 'm');
    await app.drawn();
    expect(await app.info()).toMatch(/Volume4\.938 m³/);
});

test('units and theme are remembered after a reload', async ({ app, page }) => {
    await app.open();
    await page.selectOption('#units', 'mm');
    await page.selectOption('#theme', 'dark');
    await app.open();
    expect(
        await page.evaluate(() => [
            ...['#units', '#theme'].map((s) => /** @type {HTMLSelectElement} */ (document.querySelector(s)).value),
            document.documentElement.dataset.theme,
        ]),
    ).toEqual(['mm', 'dark', 'dark']);
    expect((await app.session()).units).toBe('mm');
});

test('undo of Open and of New brings back the units of the model it goes back to, and redo those of the other', async ({
    app,
    page,
}) => {
    await app.open('');
    await app.command('new');
    await app.box(10, 10, 10);
    const shown = async () => [
        (await app.session()).units,
        await page.locator('#units').inputValue(),
        await app.info(),
    ];
    await openFile(app, { ...(await app.contents()), units: 'mm' });
    const opened = await shown();
    expect(opened).toEqual(['mm', 'mm', expect.stringContaining('3048 mm')]);
    await app.press('Control+z');
    expect(await shown()).toEqual(['ftin', 'ftin', expect.stringContaining(`10' × 10' × 10'`)]);
    await app.idle();
    expect((await kept(app)).stored, 'the browser keeps it in its own units').toMatchObject({ units: 'ftin' });
    await app.press('Control+y');
    expect(await shown()).toEqual(opened);
    await app.command('new');
    await page.selectOption('#units', 'm');
    await app.press('Control+z');
    expect(await shown()).toEqual(opened);
    await app.press('Control+y');
    expect((await shown()).slice(0, 2)).toEqual(['m', 'm']);
});
