// The picture and the camera: by mouse, wheel and touch.
import { expect, test } from './app.mjs';

const ROOF = [8, 2, 10.2]; // a point of the sample's roof that every start view shows
/** Points so far off that they move on the screen only when the camera turns: along the green axis, and overhead. */
const directions = async (app) => [await app.screenOf([0, 1e8, 0]), await app.screenOf([0, 0, 1e8])];
const moved = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Colors the user sees at points of the page, as [red, green, blue]. */
async function colorsAt(page, points) {
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(
        async ({ png, points }) => {
            const image = await createImageBitmap(
                new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
            );
            const c = new OffscreenCanvas(image.width, image.height).getContext('2d');
            c.drawImage(image, 0, 0);
            return points.map(({ x, y }) => [...c.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)]);
        },
        { png, points },
    );
}

test('the view shows the model: roof, wall and ground in their own colors', async ({ app, page }) => {
    await app.open('?sample');
    const [roof, wall, ground] = await colorsAt(page, [
        await app.at([8, 6, 11]),
        await app.at([16, 1.5, 3]),
        await app.at([18, -4, 0]),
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

/** Touch events as a screen sends them: Chromium only. */
async function touching(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, points) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
}

test('two fingers orbit and zoom the camera', async ({ app, page }) => {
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

test('one finger uses the tool (tap selects the roof)', async ({ app, page }) => {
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
