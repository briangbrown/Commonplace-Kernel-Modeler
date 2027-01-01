// Lengths as they are typed and shown, and the unit setting.
import { expect, FT, test } from './app.mjs';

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
