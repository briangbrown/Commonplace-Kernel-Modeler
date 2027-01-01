// Reference pictures: the view is drawn as it was agreed, in Chromium (D005).
// docs/architecture/testing.md says how to renew one.
import { expect, test } from './app.mjs';
import path from 'node:path';

// One size and scale for all. The eight run in one part of a CI run, so one artifact holds all that changed.
test.use({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, colorScheme: 'light' });
test.describe.configure({ mode: 'default' });

// Each picture starts at the plain address, where the first visit shows the sample building. A tab opened by a link tells
// in a bar over the view that it is not saved, and that bar would be in every picture.

// The drawing area has a fixed place and size from the first drawing on. In the application it is what the bars and the
// tools leave over, so a bar that is one pixel higher would fail all eight and hide a real change among them.
test.beforeEach(({ page }) =>
    page.addInitScript(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(
            '#app { grid-template-rows: 40px 788px minmax(0, 1fr); grid-template-columns: 92px 1032px minmax(0, 1fr); }',
        );
        document.adoptedStyleSheets = [sheet];
    }),
);

// A pixel differs from about 5 of 256 steps of gray. Playwright's own threshold, 0.2, takes the shadow on the ground
// for its light, and white faces for cream ones.
const LIMITS = { maxDiffPixelRatio: 0.001, threshold: 0.02 };

const RENEW =
    'If the new look is meant, start the workflow Pictures on this branch: docs/architecture/testing.md says how';

/**
 * Compares the drawing area with its reference, together with the tools beside it when `tools` is set. References come
 * from CI and are compared there alone: another processor may draw a little differently. Everywhere else this draws the
 * picture, keeps it, and says that nothing was compared.
 */
async function compare(app, name, { tools = false } = {}) {
    await app.idle();
    const { x, y, width, height } = await app.page.locator('#view').boundingBox();
    const clip = tools ? { x: 0, y, width: x + width, height } : { x, y, width, height };
    const picture = /** @type {const} */ ({ animations: 'disabled', caret: 'hide', scale: 'css', clip });
    if (process.env.CI) {
        await expect(app.page, RENEW).toHaveScreenshot(`${name}.png`, { ...picture, ...LIMITS });
        return;
    }
    const kept = test.info().outputPath(`${name}-actual.png`);
    await app.page.screenshot({ ...picture, path: kept });
    const place = path.relative(process.cwd(), kept);
    console.log(`NOT COMPARED: ${name}.png. Only CI compares reference pictures. This one is ${place}`);
}

test('the sample building in the light theme, beside the tools', async ({ app }) => {
    await app.open('');
    await compare(app, 'light-theme', { tools: true });
});

test('the sample building in the dark theme, beside the tools', async ({ app, page }) => {
    await app.open('');
    await page.selectOption('#theme', 'dark');
    await compare(app, 'dark-theme', { tools: true });
});

test('the sample building from the front, with the horizon and the axes', async ({ app }) => {
    await app.open('');
    await app.view('front');
    await compare(app, 'front');
});

test('the sample building from behind, on the side of its shadow', async ({ app }) => {
    await app.open('');
    await app.drag([8, 2, 10.2], { dx: 460, dy: -20 }, { button: 'middle' });
    await app.view('fit');
    await compare(app, 'behind');
});

test('a selected face and a selected group', async ({ app }) => {
    await app.open('');
    await app.click([16, 1.5, 3]);
    await app.click([4.5, -4.667, 4], { hold: 'Shift' });
    await compare(app, 'selection');
});

test('an edited group, with the rest faded', async ({ app }) => {
    await app.open('');
    await app.click([8, 6, 11], { count: 2 });
    await compare(app, 'edited-group');
});

test('a wall being pushed to a point, with its preview and the snap label', async ({ app }) => {
    await app.open('');
    await app.press('p');
    await app.click([15, 0, 2]);
    await app.hover([17, -1, 8.4]); // a corner of the roof, away from faces in the plane of the pushed wall
    await compare(app, 'push-preview');
});

test('back faces, seen from above and through a hole', async ({ app }) => {
    await app.open('');
    await app.command('new');
    await app.box(8, 6, 4);
    await app.press('r');
    await app.click([2, 0, 1]);
    await app.hover([4, 0, 2]);
    await app.type(`4',2'`);
    await app.press('Space');
    await app.click([4, 0, 2]);
    await app.press('Delete');
    await app.click([4, 3, 4]);
    await app.press('Delete', 'Escape');
    await compare(app, 'back-faces');
});
