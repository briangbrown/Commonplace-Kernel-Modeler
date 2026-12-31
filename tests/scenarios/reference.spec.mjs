// Reference pictures: the view is drawn as it was agreed, in Chromium (D005).
// docs/architecture/testing.md says how to renew one.
import { expect, test } from './app.mjs';
import fs from 'node:fs';
import path from 'node:path';

// One size and scale for all. The eight run in one part of a CI run, so one artifact holds all that changed.
test.use({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, colorScheme: 'light' });
test.describe.configure({ mode: 'default' });

// A pixel differs from about 5 of 256 steps of gray. Playwright's own threshold, 0.2, takes the shadow on the ground
// for its light, and white faces for cream ones.
const LIMITS = { maxDiffPixelRatio: 0.001, threshold: 0.02 };

/**
 * Compares the drawing area with its reference, together with the tools beside it when `tools` is set. References come
 * from CI and are compared there alone: another processor may draw a little differently. Everywhere else this draws the
 * picture, keeps it, and says that nothing was compared.
 */
async function compare(app, name, { tools = false } = {}) {
    await app.idle();
    const { x, y, width, height } = await app.page.locator('#view').boundingBox();
    // whole pixels inside the view: its frame may lie between two
    const [left, top] = [tools ? 0 : Math.ceil(x), Math.ceil(y)];
    const clip = { x: left, y: top, width: Math.floor(x + width) - left, height: Math.floor(y + height) - top };
    const picture = /** @type {const} */ ({ animations: 'disabled', caret: 'hide', scale: 'css' });
    const file = `${name}.png`;
    if (process.env.CI && fs.existsSync(test.info().snapshotPath(file))) {
        await expect(app.page).toHaveScreenshot(file, { ...picture, ...LIMITS, clip });
        return;
    }
    const kept = test.info().outputPath(`${name}-actual.png`);
    await app.page.screenshot({ ...picture, clip, path: kept });
    if (process.env.CI)
        throw new Error(
            `There is no reference picture tests/pictures/${file}. Look at ${name}-actual.png in the artifact of this job, and commit it as ${file}.`,
        );
    const place = path.relative(process.cwd(), kept);
    console.log(`NOT COMPARED: ${file}. Only CI compares reference pictures. This one is ${place}`);
}

test('the sample building in the light theme, beside the tools', async ({ app }) => {
    await app.open('?sample');
    await compare(app, 'light-theme', { tools: true });
});

test('the sample building in the dark theme, beside the tools', async ({ app, page }) => {
    await app.open('?sample');
    await page.selectOption('#theme', 'dark');
    await compare(app, 'dark-theme', { tools: true });
});

test('the sample building from the front, with the horizon and the axes', async ({ app }) => {
    await app.open('?sample');
    await app.view('front');
    await compare(app, 'front');
});

test('the sample building from behind, on the side of its shadow', async ({ app }) => {
    await app.open('?sample');
    await app.drag([8, 2, 10.2], { dx: 460, dy: -20 }, { button: 'middle' });
    await app.view('fit');
    await compare(app, 'behind');
});

test('a selected face and a selected group', async ({ app }) => {
    await app.open('?sample');
    await app.click([16, 1.5, 3]);
    await app.click([4.5, -4.667, 4], { hold: 'Shift' });
    await compare(app, 'selection');
});

test('an edited group, with the rest faded', async ({ app }) => {
    await app.open('?sample');
    await app.click([8, 6, 11], { count: 2 });
    await compare(app, 'edited-group');
});

test('a wall being pushed to a point, with its preview and the snap label', async ({ app }) => {
    await app.open('?sample');
    await app.press('p');
    await app.click([15, 0, 2]);
    await app.hover([17, -1, 8.4]); // a corner of the roof, away from faces in the plane of the pushed wall
    await compare(app, 'push-preview');
});

test('back faces, seen from above and through a hole', async ({ app }) => {
    await app.open();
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
