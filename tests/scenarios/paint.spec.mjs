// Paint: what a color is, and what the panel makes of a value from a file.
import { expect, FT, test } from './app.mjs';

/** The front face of a box from `app.box()`. */
const frontOf = async (app) => (await app.parts())[0].q.pickFace([2 * FT, -FT, 2 * FT], [0, 1, 0]).faceId;

test('direct: paint is written #rrggbb, and anything else is refused without a change', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    const front = await frontOf(app),
        before = await app.contents(),
        { undo } = await app.session();
    for (const color of ['<b>red</b>', 'red', '#12345', '#1234567', 'url(x)', 7, {}]) {
        const answer = await app.run('paint', { faces: [front], color });
        expect(answer.ok, `paint ${JSON.stringify(color)}`).toBe(false);
        expect(answer.error.message).toContain('#rrggbb');
    }
    expect([await app.contents(), (await app.session()).undo], 'nothing changed').toEqual([before, undo]);
    expect((await app.run('paint', { faces: [front], color: '#C96F4A' })).ok).toBe(true);
    expect((await app.contents()).root.colors, 'a color paints the face').toEqual([[front, '#C96F4A']]);
    expect((await app.run('paint', { faces: [front], color: null })).ok).toBe(true);
    expect((await app.contents()).root.colors, 'no color takes it off').toEqual([]);
});

test('a file whose paint value is no color is refused, and the text in it never becomes markup', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('b');
    await app.click([2, 0, 2]);
    const { bytes } = await app.download('save'),
        before = await app.contents();
    await app.openFile({
        name: 'odd.json',
        mimeType: 'application/json',
        buffer: Buffer.from(bytes.toString().replace('"#c96f4a"', '"<b>red</b>"')),
    });
    expect((await app.session()).status).toEqual({
        text: 'This file is damaged, at root.colors.0.1. Try another copy of it.',
        error: true,
    });
    expect(await app.contents()).toEqual(before);
});

test('a group name in a file that is markup shows as text in the info panel', async ({ app, page }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.click([2, 0, 2], { count: 3 });
    await app.press('g');
    const { bytes } = await app.download('save');
    await app.openFile({
        name: 'odd.json',
        mimeType: 'application/json',
        buffer: Buffer.from(bytes.toString().replace('"Group"', '"<b>red</b>"')),
    });
    await app.click([2, 0, 2]);
    expect(await app.info()).toContain('<b>red</b>');
    expect(await page.locator('#side b').count(), 'nothing in it became markup').toBe(0);
});
