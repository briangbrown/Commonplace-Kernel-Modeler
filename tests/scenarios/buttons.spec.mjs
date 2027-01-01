// Every button works from the keyboard, and after the mouse the keys go to the model as before (D001-9, A11Y-1).
import { expect, test } from './app.mjs';

const canvas = (page) => page.locator('#view canvas');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const tool = async (app) => (await app.session()).tool;

/**
 * Gives every button that is shown and enabled the focus, and presses Enter and then Space. The clicks are counted and go
 * no further, so that each button finds the page as it was. Answers with the clicks of each button, by its name.
 */
async function pressAll(page) {
    const clicks = await page.evaluateHandle(() => {
        const list = [];
        const note = (e) => {
            e.stopImmediatePropagation();
            e.preventDefault();
            list.push(e.target === document.activeElement);
        };
        window.addEventListener('click', note, true);
        return { take: () => list.splice(0), stop: () => window.removeEventListener('click', note, true) };
    });
    const found = [];
    for (const b of await page.locator('button:visible:enabled').all()) {
        const name = await b.evaluate((e) => e.title || e.textContent),
            counts = [];
        await b.focus();
        for (const key of ['Enter', 'Space']) {
            await page.keyboard.press(key);
            counts.push(await clicks.evaluate((c) => c.take()));
        }
        found.push({ name, clicks: counts });
    }
    await clicks.evaluate((c) => c.stop());
    return found;
}

test('Enter and Space each press every button once, and do nothing else', { tag: '@core' }, async ({ app, page }) => {
    await app.open('?sample');
    await app.press('l');
    const row = (name) => page.locator('#outline button', { hasText: name });
    const states = {
        'nothing selected': () => {},
        'a group selected': () => row('Floor').click(),
        'two groups selected': () => row('Porch deck').click({ modifiers: ['Shift'] }),
        'a group being edited': () => row('Floor').dispatchEvent('dblclick'),
    };
    const names = new Set();
    for (const [state, reach] of Object.entries(states)) {
        await reach();
        await app.drawn();
        const before = await app.session(),
            found = await pressAll(page);
        expect(
            found.filter(({ clicks }) => JSON.stringify(clicks) !== '[[true],[true]]'),
            `${state}: buttons without one click for each key`,
        ).toEqual([]);
        expect(await app.session(), `${state}: the keys did nothing else`).toEqual(before);
        for (const { name } of found) names.add(name);
        if (state === 'nothing selected')
            expect(found.length, 'the 51 of the review, and those added since').toBeGreaterThan(51);
    }
    for (const name of [
        'Edit',
        'Unite into the model (closed solids only)',
        'Cut the second selected group out of the first',
        'Done (Esc)',
        'Save a file',
    ])
        expect([...names]).toContain(name);
});

test('a tool button pressed by key chooses its tool and keeps the focus, and letters still choose tools', async ({
    app,
    page,
}) => {
    await app.open();
    const buttons = await page.locator('.tool:not([data-tool=fit], [data-tool=group])').all();
    for (const key of ['Enter', 'Space'])
        for (const b of buttons) {
            const id = await b.getAttribute('data-tool');
            await app.press(id === 'line' ? 'r' : 'l');
            await b.focus();
            await app.press(key);
            expect(await tool(app), `${key} on ${id}`).toBe(id);
            await expect(b).toBeFocused();
        }
    await app.press('p');
    expect(await tool(app), 'a letter while a button has the focus').toBe('push');
});

test('with Tab and the keyboard alone: view, paint, group list, files and New', async ({ app, page }) => {
    await app.open('?sample');
    const corner = [16, 12, 8],
        iso = await app.screenOf(corner);
    await button(page, 'Top').focus();
    await app.press('Enter');
    expect(await app.screenOf(corner), 'Top turns the view').not.toEqual(iso);
    await app.press('Tab');
    await expect(button(page, 'Front'), 'Tab goes on from there').toBeFocused();

    await page.locator('#outline button', { hasText: 'Floor' }).focus();
    await app.press('Enter');
    expect(await app.info()).toMatch(/^Group “Floor”/);
    await expect(page.locator('#outline button', { hasText: 'Floor' }), 'the row keeps the focus').toBeFocused();
    await page.focus('.sw[data-color="#a8482e"]');
    await app.press('Space');
    const painted = (await app.parts()).find((p) => p.name === 'Floor').colors;
    expect([...new Set(painted.values())], 'a color paints the selected group').toEqual(['#a8482e']);

    await button(page, 'Save').focus();
    expect((await app.download(() => app.press('Space')))?.name).toBe('model.plumbline.json');
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Open').focus();
    await app.press('Enter');
    await chooser;
    await button(page, 'New').focus();
    await app.press('Enter');
    expect((await app.model()).groups).toEqual([]);
});

test('Enter on a button applies no value and ends no line, and a value typed there is still a value', async ({
    app,
    page,
}) => {
    await app.open();
    await app.press('l');
    await app.click([0, 0, 0]);
    await app.hover([3, 0, 0]);
    await app.press('5', 'Tab');
    await button(page, 'Fit').focus();
    await app.press('Enter', 'Space');
    expect((await app.model()).edges, 'moving on with Tab ended the value').toBe(0);
    await expect(page.locator('#vcb')).not.toHaveClass(/typing/);
    await page.keyboard.type(`2' 6"`);
    await app.press('Enter');
    const { edges, box } = await app.model();
    expect([edges, box[3]], 'the line went on, and its value holds a space').toEqual([1, expect.closeTo(2.5, 6)]);
    expect(await tool(app)).toBe('line');
    await expect(button(page, 'Fit')).toBeFocused();
});

test('a stray digit does not take Enter from a button', async ({ app, page }) => {
    await app.open();
    await app.press('b');
    await page.focus('[data-tool="push"]');
    await app.press('4', 'Enter');
    expect(await tool(app)).toBe('push');
});

test('when a button goes away or is turned off by its own press, the model gets the focus', async ({ app, page }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g');
    await button(page, 'Edit').focus();
    await app.press('Enter');
    expect((await app.session()).editing).not.toBe(null);
    await expect(canvas(page), 'after Edit').toBeFocused();
    await button(page, 'Done (Esc)').focus();
    await app.press('Space');
    expect((await app.session()).editing).toBe(null);
    await expect(canvas(page), 'after Done').toBeFocused();
    await button(page, 'Undo').focus();
    await app.press('Enter');
    await expect(button(page, 'Undo'), 'there is more to undo').toBeFocused();
    await app.press('Enter', 'Enter');
    expect((await app.session()).undo).toBe(0);
    await expect(canvas(page), 'after the last Undo').toBeFocused();
});

test('a held Enter presses a button once', async ({ app, page }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('Control+a', 'g');
    const { undo } = await app.session();
    await button(page, 'Undo').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await app.drawn();
    expect((await app.session()).undo).toBe(undo - 1);
});

test('after the mouse, Enter and Space are for the model, also when the press slid off the button', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.hover([3, 2, 4]);
    await app.type(`1'`);
    await app.command('fit');
    await app.type(`2'`);
    expect((await app.model()).volume, 'Enter applied the value to the push before').toBeCloseTo(120, 2);
    const at = await page.locator('[data-tool="rect"]').boundingBox(),
        beside = await app.at([3, 2, 5]);
    for (const which of /** @type {('left' | 'right')[]} */ (['left', 'right'])) {
        await app.press('l');
        await page.mouse.move(at.x + 5, at.y + 5);
        await page.mouse.down({ button: which });
        if (which === 'left') await page.mouse.move(beside.x, beside.y);
        await page.mouse.up({ button: which });
        await app.press('Space');
        expect(await tool(app), `Space after a press of the ${which} button that chose nothing`).toBe('select');
    }
});

test('arrow keys step through a menu that has the focus', async ({ app, page }) => {
    await app.open();
    await page.focus('#units');
    await app.press('ArrowDown');
    expect((await app.session()).units).toBe('m');
    await expect(page.locator('#units')).toBeFocused();
    await app.press('ArrowDown');
    expect((await app.session()).units).toBe('mm');
    await expect(page.locator('#units')).toBeFocused();
});
