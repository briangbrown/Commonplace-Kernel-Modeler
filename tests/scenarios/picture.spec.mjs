// The exported picture: what the view shows, at its size in pixels, without what only helps while working.
import { expect, test } from './app.mjs';

/** The size of a PNG, and its colors at some places as [red, green, blue]. The browser decodes it. */
function read(page, bytes, places = []) {
    return page.evaluate(
        async ({ png, places }) => {
            const image = await createImageBitmap(
                new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
            );
            const c = new OffscreenCanvas(image.width, image.height).getContext('2d');
            c.drawImage(image, 0, 0);
            return {
                size: [image.width, image.height],
                colors: places.map(([x, y]) => [
                    ...c.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3),
                ]),
            };
        },
        { png: bytes.toString('base64'), places },
    );
}
/** The picture through the test hook, for a gesture that the way to the button would change. */
const picture = async (page) =>
    Buffer.from(
        await page.evaluate(async () =>
            btoa(Array.from(await plumbline.export('png'), (b) => String.fromCharCode(b)).join('')),
        ),
        'base64',
    );

for (const density of [1, 2])
    test.describe(`${density} pixels to a CSS pixel`, () => {
        test.use({ deviceScaleFactor: density });
        test(`the picture has the pixels of the view, and a selected face in its own color, at density ${density}`, async ({
            app,
            page,
        }) => {
            await app.open();
            await app.box(8, 6, 4);
            await app.press('b');
            await page.click('[data-color="#c96f4a"]');
            await app.click([4, 0, 2]);
            await app.press('Space');
            const view = await page.locator('#view').boundingBox(),
                at = await app.at([4, 0, 2]);
            // twice as wide as the marks of a selected face need to repeat, because its own color is seen between them
            const WIDE = 20;
            const places = Array.from({ length: 10 * WIDE }, (_, i) =>
                [at.x - view.x + (i % WIDE), at.y - view.y + Math.floor(i / WIDE)].map((c) => c * density),
            );
            const repeatsAfter = (colors, n) =>
                colors.every((color, i) => i % WIDE >= WIDE - n || `${color}` === `${colors[i + n]}`);
            const shown = async () => read(page, await app.screen(view), places);
            const plain = await shown();
            await app.click([4, 0, 2]);
            const selected = await shown(),
                { selection } = await app.session();
            expect(selection.faces).toHaveLength(1);
            expect(selected.colors, 'the screen marks the selected face').not.toEqual(plain.colors);
            expect(
                Array.from({ length: WIDE - 1 }, (_, i) => i + 1).find((n) => repeatsAfter(selected.colors, n)),
                'CSS pixels from one dot of a row to the next, at every density',
            ).toBe(10);
            const file = await app.download('png');
            expect(file?.name).toBe('model.png');
            const { size, colors } = await read(page, file.bytes, places),
                [face] = colors;
            expect(size, 'the whole CSS pixels of the view, times the density').toEqual(
                [view.width, view.height].map((n) => Math.floor(n) * density),
            );
            expect(colors, 'the color the face has on the screen when it is not selected').toEqual(plain.colors);
            expect(face[0], `it is painted red-brown: ${face}`).toBeGreaterThan(face[2] + 60);
            await app.drawn();
            expect((await shown()).colors, 'the screen still marks it').toEqual(selected.colors);
            expect((await app.session()).selection).toEqual(selection);
        });
    });

test('a picture leaves out every mark of a tool in use, and the screen keeps them', async ({ app, page }) => {
    await app.open('?sample');
    const plain = await picture(page),
        bare = await app.screen();
    const same = async (when) => {
        await app.idle();
        const screen = await app.screen();
        expect(screen.equals(bare), `${when}: the screen shows the marks`).toBe(false);
        expect((await picture(page)).equals(plain), `${when}: the picture does not`).toBe(true);
        await app.drawn();
        expect((await app.screen()).equals(screen), `${when}: the screen is as before`).toBe(true);
    };
    await app.press('Control+a');
    await same('everything selected');
    await app.press('Escape', 'm');
    await app.click([4.5, -4.667, 4]);
    await app.hover([9, -4.667, 4]);
    await same('a group on the move');
    await app.press('Escape', 't');
    await app.click([0, 0, 0]);
    await app.hover([6, 0, 1]);
    await same('a measurement');
    await app.press('Escape', 'p');
    await app.hover([15, 0, 2]);
    await same('a face under the pointer');
    await app.click([15, 0, 2]);
    await app.nudge(-40, 30);
    await same('a wall being pushed');
    await app.press('Escape', 'Space');
    await app.click([8, 6, 11], { count: 2 });
    expect((await app.session()).editing, 'inside the roof').not.toBeNull();
    await app.click([8, 2, 10.2]);
    await same('the rest faded around an edited group');
});

test('no picture: an empty model, no room, a browser that refuses and a lost view each say so', async ({
    app,
    page,
}) => {
    const files = [];
    page.on('download', (d) => files.push(d.suggestedFilename()));
    const refused = async () => {
        await app.command('png');
        const { status } = await app.session();
        expect(status.error, status.text).toBe(true);
        return status.text;
    };
    await app.open();
    expect(await refused()).toBe('There is nothing to export.');
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g');
    const { groups, faces } = await app.model();
    expect([groups.length, faces], 'the whole model is one group').toEqual([1, 0]);
    expect((await picture(page)).length, 'which is something to export').toBeGreaterThan(1000);
    await page.setViewportSize({ width: 1360, height: 80 });
    expect(await refused()).toMatch(/^The view is too small/);
    await page.setViewportSize({ width: 1360, height: 860 });
    await page.evaluate(() => {
        document.querySelector('canvas').toBlob = (done) => done(null);
    });
    expect(await refused()).toMatch(/^The browser could not make the picture/);
    await page.evaluate(() => {
        delete document.querySelector('canvas').toBlob;
    });
    await page.evaluate(() =>
        document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(),
    );
    expect(await refused()).toMatch(/^The 3D view has stopped/);
    expect(files, 'and no file arrives').toEqual([]);
});

test('the view keeps no copy of itself for reading later, and stays on the screen without it', async ({
    app,
    page,
}) => {
    await app.open('?sample');
    const settings = await page.evaluate(() =>
        document.querySelector('canvas').getContext('webgl2').getContextAttributes(),
    );
    expect(settings.preserveDrawingBuffer).toBe(false);
    const first = await app.screen();
    // several frames of the browser in which the application draws nothing
    await page.evaluate(async () => {
        for (let i = 0; i < 5; i++) await new Promise((done) => requestAnimationFrame(done));
    });
    expect((await app.screen()).equals(first)).toBe(true);
});
