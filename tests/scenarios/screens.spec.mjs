// A window that goes from one screen to another of a different density. A file of its own, because the browser gets its
// screens when it starts. The density that Playwright can set in an open page tells no media query of the change.
import { expect, test } from './app.mjs';

const DENSITIES = [1, 2, 1.25, 3],
    SCREENS = DENSITIES.map((density, i) => `{${1600 * i},0 1600x1000 devicePixelRatio=${density}}`);
test.use({
    viewport: null,
    // the other engines do not start with an option that they do not know, and leave the test out
    launchOptions: async ({ browserName, launchOptions }, use) => {
        const more = browserName === 'chromium' ? [`--screen-info=${SCREENS.join('')}`] : [];
        await use({ ...launchOptions, args: [...(launchOptions.args ?? []), ...more] });
    },
});

test('the picture is as sharp as the screen, also when the window goes to another screen', async ({ app, page }) => {
    const browser = await page.context().newCDPSession(page),
        { windowId } = await browser.send('Browser.getWindowForTarget');
    const moveTo = (screen) =>
        browser.send('Browser.setWindowBounds', {
            windowId,
            bounds: { left: 1600 * screen + 20, top: 20, width: 1360, height: 860 },
        });
    await moveTo(0);
    await app.open('?sample');
    const canvas = page.locator('#view canvas'),
        perPixel = () => canvas.evaluate((c) => /** @type {HTMLCanvasElement} */ (c).width / c.clientWidth),
        width = () => canvas.evaluate((c) => c.clientWidth);
    const wall = await app.colors([[16, 1.5, 3]]),
        wide = await width();
    for (const screen of [1, 2, 3, 0]) {
        await moveTo(screen);
        // above 2, more pixels would show nothing more
        const density = DENSITIES[screen];
        await expect.poll(perPixel, `on a screen of density ${density}`).toBeCloseTo(Math.min(density, 2), 2);
        expect(await width(), 'the view has the same size').toBe(wide);
        await app.drawn();
    }
    expect(await app.colors([[16, 1.5, 3]]), 'and the model is drawn on it').toEqual(wall);
});
