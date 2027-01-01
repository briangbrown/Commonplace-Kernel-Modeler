// The picture and the camera: by mouse, wheel and touch.
import { expect, test } from './app.mjs';
import { touching } from './recording.mjs';

const ROOF = [8, 2, 10.2]; // a point of the sample's roof that every start view shows
/** Points so far off that they move on the screen only when the camera turns: along the green axis, and overhead. */
const directions = async (app) => [await app.screenOf([0, 1e8, 0]), await app.screenOf([0, 0, 1e8])];
const moved = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('the view shows the model: roof, wall and ground in their own colors', async ({ app }) => {
    await app.open('?sample');
    const [roof, wall, ground] = await app.colors([
        [8, 6, 11],
        [16, 1.5, 3],
        [18, -4, 0],
    ]);
    const apart = (a, b) => Math.max(...a.map((c, i) => Math.abs(c - b[i])));
    expect(roof[0], `the roof is red: ${roof}`).toBeGreaterThan(roof[2] + 60);
    expect(apart(roof, wall), `roof ${roof}, wall ${wall}`).toBeGreaterThan(40);
    expect(apart(wall, ground), `wall ${wall}, ground ${ground}`).toBeGreaterThan(10);
});

test('the wheel zooms toward the cursor', { tag: '@core' }, async ({ app }) => {
    await app.open('?sample');
    const other = [16, 12, 8],
        before = [await app.at(ROOF), await app.screenOf(other)];
    await app.wheel(ROOF, -240);
    const near = [await app.screenOf(ROOF), await app.screenOf(other)];
    expect(moved(near[0], before[0]), 'the point under the cursor stays').toBeLessThan(1);
    expect(moved(near[0], near[1]), 'the model grows').toBeGreaterThan(1.2 * moved(before[0], before[1]));
    await app.wheel(ROOF, 240);
    expect(moved(await app.screenOf(other), before[1]), 'and shrinks back').toBeLessThan(1);
});

test('a wheel that counts in lines zooms as far as one that counts in pixels', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    const { x, y } = await app.at([3, 2, 3]);
    // Playwright's wheel counts in pixels. Firefox counts in lines, 3 for a notch.
    const turned = async (init) => {
        await app.view('iso');
        await page.evaluate((o) => document.querySelector('#view canvas').dispatchEvent(new WheelEvent('wheel', o)), {
            clientX: x,
            clientY: y,
            cancelable: true,
            ...init,
        });
        await app.drawn();
        return app.screenOf([0, 0, 0]);
    };
    const still = await turned({ deltaMode: 0, deltaY: 0 }),
        pixels = await turned({ deltaMode: 0, deltaY: -99 });
    expect(moved(pixels, still), 'it zooms').toBeGreaterThan(20);
    expect(await turned({ deltaMode: 1, deltaY: -3 })).toEqual(pixels);
});

test('each view button shows the model from the side that it names', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    const center = [3, 2, 1.5];
    /** Where the red, green and blue axes point on the screen. One that points at the user, or away, has no direction there. */
    const axes = async () => {
        const [from, ...to] = await app.screens([center, [4, 2, 1.5], [3, 3, 1.5], [3, 2, 2.5]]);
        return to.map(({ x, y }) => {
            const across = Math.abs(x - from.x) < 1 ? '' : x > from.x ? 'right' : 'left',
                up = Math.abs(y - from.y) < 1 ? '' : y < from.y ? 'up' : 'down';
            return [across, up].filter(Boolean).join(' and ');
        });
    };
    for (const [name, red, green, blue] of [
        ['front', 'right', '', 'up'],
        ['right', '', 'right', 'up'],
        ['back', 'left', '', 'up'],
        ['left', '', 'left', 'up'],
        ['top', 'right', 'up', ''],
        ['iso', 'right and down', 'right and up', 'up'],
    ]) {
        await app.command(`view-${name}`);
        expect(await axes(), name).toEqual([red, green, blue]);
    }
});

test('a middle-drag turns the camera', async ({ app }) => {
    await app.open('?sample');
    const [green, up] = await directions(app),
        pivot = await app.at(ROOF);
    await app.drag(ROOF, { dx: 90, dy: 30 }, { button: 'middle' });
    const [green2, up2] = await directions(app);
    // from this view, a turn of 0.1 radians sideways is 200 pixels, and one of 0.03 in height is 155
    expect(Math.abs(green2.x - green.x), 'sideways').toBeGreaterThan(210);
    expect(Math.abs(up2.y - up.y), 'and in height').toBeGreaterThan(165);
    expect(moved(await app.screenOf(ROOF), pivot), 'about the point under the cursor').toBeLessThan(1);
});

test('a Shift and right-drag slides it without turning', async ({ app }) => {
    await app.open('?sample');
    const before = await directions(app),
        start = await app.at(ROOF);
    await app.drag(ROOF, { dx: 80, dy: 20 }, { button: 'right', hold: 'Shift' });
    const after = await directions(app),
        end = await app.screenOf(ROOF);
    expect(
        [moved(before[0], after[0]), moved(before[1], after[1])].map((d) => +d.toFixed(2)),
        'no turn',
    ).toEqual([0, 0]);
    expect([end.x - start.x, end.y - start.y].map(Math.round), 'the point under the cursor goes with it').toEqual([
        80, 20,
    ]);
});

test('two fingers orbit and zoom the camera', { tag: '@touch' }, async ({ app, page }) => {
    await app.open('?sample');
    const touch = await touching(page),
        b = await page.locator('#view').boundingBox(),
        x = b.x + b.width / 2,
        y = b.y + b.height / 2;
    const size = async () => moved(await app.screenOf([0, 0, 0]), await app.screenOf([0, 0, 8]));
    const [, up] = await directions(app),
        height = await size();
    await touch('touchStart', [[x - 60, y]]);
    await touch('touchMove', [
        [x - 60, y],
        [x + 60, y],
    ]);
    for (let i = 1; i <= 6; i++)
        await touch('touchMove', [
            [x - 60 - i * 8, y + i * 6],
            [x + 60 + i * 8, y + i * 6],
        ]);
    await touch('touchEnd', []);
    await app.drawn();
    expect(Math.abs((await directions(app))[1].y - up.y), 'orbit').toBeGreaterThan(165);
    expect(await size(), 'zoom').toBeGreaterThan(1.2 * height);
});

/** Slides one finger from a point of the model, by pixels, and leaves it on the glass. The page gets the last move with what comes next. */
async function slide(app, touch, from, dx, dy) {
    const { x, y } = await app.at(from);
    await touch('touchStart', [[x, y]]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [[x + (i * dx) / 5, y + (i * dy) / 5]]);
    return [x + dx, y + dy];
}

test('one finger turns the view with Orbit and slides it with Pan, until it lifts or is taken away', {
    tag: '@touch',
}, async ({ app, page }) => {
    await app.open('?sample');
    const touch = await touching(page),
        pivot = await app.at(ROOF),
        before = await directions(app);
    await app.press('o');
    await slide(app, touch, ROOF, 90, 30);
    await touch('touchEnd', []);
    await app.drawn();
    const turned = await directions(app);
    expect(Math.abs(turned[0].x - before[0].x), 'Orbit turns it sideways').toBeGreaterThan(210);
    expect(Math.abs(turned[1].y - before[1].y), 'and in height').toBeGreaterThan(165);
    expect(moved(await app.screenOf(ROOF), pivot), 'about the point under the finger').toBeLessThan(1);
    await app.hover([4, 2, 10]);
    expect(await directions(app), 'the mouse moves, and no finger is down').toEqual(turned);

    await app.press('h');
    await slide(app, touch, ROOF, 80, 20);
    await touch('touchCancel', []);
    await app.drawn();
    const slid = await app.screenOf(ROOF);
    expect([slid.x - pivot.x, slid.y - pivot.y].map(Math.round), 'Pan takes the point along').toEqual([80, 20]);
    expect(moved((await directions(app))[0], turned[0]), 'without a turn').toBeLessThan(0.01);
    await app.hover([4, 2, 10]);
    expect(await app.screenOf(ROOF), 'the system took the finger away').toEqual(slid);
});

test('a second finger beside the one that turns the view zooms, and both lifted end it', {
    tag: '@touch',
}, async ({ app, page }) => {
    await app.open('?sample');
    const touch = await touching(page);
    const size = async () => moved(await app.screenOf([0, 0, 0]), await app.screenOf([0, 0, 8]));
    const height = await size();
    await app.press('o');
    const [x, y] = await slide(app, touch, ROOF, 30, 10);
    for (const apart of [60, 80, 100, 120])
        await touch('touchMove', [
            [x, y],
            [x + apart, y],
        ]);
    await touch('touchEnd', []);
    await app.drawn();
    expect(await size(), 'twice as far apart').toBeGreaterThan(1.2 * height);
    const after = await directions(app);
    await app.hover([4, 2, 10]);
    expect(await directions(app), 'the mouse moves, and no finger is down').toEqual(after);
});

test('one finger uses the tool (tap selects the roof)', { tag: '@touch' }, async ({ app, page }) => {
    await app.open('?sample');
    const touch = await touching(page),
        roof = await app.at(ROOF);
    expect((await app.session()).selection.instances).toEqual([]);
    await touch('touchStart', [[roof.x, roof.y]]);
    await touch('touchEnd', []);
    await app.drawn();
    const { groups } = await app.model(),
        { selection } = await app.session();
    expect(selection.instances.map((id) => groups.find((g) => g.id === id).name)).toEqual(['Roof']);
});

test('a view that the browser takes away says so, every edit counts, and it comes back by itself as it would have been', async ({
    app,
    page,
}) => {
    /** A building with shadows and edges, a selection and a label, and a line drawn on the ground. */
    const scene = async (between) => {
        await app.open('?sample');
        await app.view('iso');
        await between();
        await app.lines([
            [
                [18, 0, 0],
                [18, 9, 0],
            ],
        ]);
        await app.click([16, 1.5, 3]);
        await app.press('l');
        await app.hover([16, 0, 8]);
        await expect(page.locator('#snaplabel')).toBeVisible();
    };
    const lost = page.locator('#notices').getByText('The browser has stopped drawing the model.');
    await scene(async () => {});
    const save = page.locator('#notice-view').getByRole('button', { name: 'Save a file' });
    const view = await page.locator('#view').boundingBox(),
        undisturbed = await app.screen(view);
    const exported = (await app.download('png')).bytes;

    await scene(async () => {
        await page.evaluate(() => {
            const loss = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
            loss.loseContext();
            document.addEventListener('returned', () => loss.restoreContext());
        });
        const file = JSON.parse((await app.download(() => save.click())).bytes);
        expect(file, 'the model can be saved meanwhile').toEqual(await app.contents());
    });
    await expect(lost).toBeVisible();
    expect((await app.session()).undo, 'the line is drawn').toBe(1);
    await page.evaluate(() => document.dispatchEvent(new Event('returned')));
    await expect(lost).toHaveCount(0);
    await app.drawn();
    expect((await app.screen(view)).equals(undisturbed), 'the same view').toBe(true);
    expect((await app.download('png')).bytes.equals(exported), 'the same exported picture').toBe(true);
    await app.press('Escape');
    await app.command('undo');
    expect((await app.session()).undo).toBe(0);
});

/** Counts in the page how often the size of the view is read, and how often a direction is worked out from an angle. */
function countReads() {
    const reads = { size: 0, angle: 0 };
    Object.assign(window, { reads });
    const { get } = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
    Object.defineProperty(Element.prototype, 'clientWidth', {
        get() {
            if (this.id === 'view') reads.size++;
            return get.call(this);
        },
    });
    const { cos } = Math;
    Math.cos = (angle) => {
        reads.angle++;
        return cos(angle);
    };
}
test('snapping reads the size of the view once for each change of it, and its direction once for each turn', async ({
    app,
    page,
}) => {
    await page.addInitScript(countReads);
    await app.open();
    await app.box(6, 4, 3);
    await app.press('l');
    const reads = () => page.evaluate('({ ...reads })');
    const since = async (before) => {
        const now = await reads();
        return { size: now.size - before.size, angle: now.angle - before.angle };
    };
    const snaps = async () => {
        const labels = [];
        for (const p of [
            [6, 0, 3],
            [3, 0, 3],
            [1.3, 0, 3],
            [2, 1.5, 3],
        ]) {
            await app.hover(p);
            labels.push(await app.snap());
        }
        return labels;
    };
    const LABELS = ['Endpoint', 'Midpoint', 'On Edge', 'On Face'];
    let before = await reads();
    expect(await snaps()).toEqual(LABELS);
    expect(await since(before), 'the pointer moves over a view that stands still').toEqual({ size: 0, angle: 0 });

    before = await reads();
    await page.setViewportSize({ width: 1100, height: 800 });
    await expect.poll(async () => (await since(before)).size, 'the window got smaller').toBe(1);
    await app.drawn();
    expect(await snaps(), 'and snapping follows').toEqual(LABELS);
    expect((await since(before)).size).toBe(1);

    await app.view('iso');
    before = await reads();
    await app.drag([2, 1.5, 3], { dx: 60, dy: -20 }, { button: 'middle' });
    expect((await since(before)).angle, 'the view turned').toBeGreaterThan(0);
    await app.view('front');
    await app.nudge(0, -400); // over the horizon, where nothing is under the pointer
    await app.view('iso');
    expect(await snaps(), 'and snapping follows').toEqual(LABELS);
});
