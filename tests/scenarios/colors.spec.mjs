// Colors at named points of the view, as the user sees them. They need no reference picture and must hold in every
// engine, so they compare hue, strength and lightness, never exact values (D005).
import { expect, test } from './app.mjs';

const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** The weakest and the strongest channel, and how far apart they are: 0 for a gray. */
const range = (c) => ({ low: Math.min(...c), high: Math.max(...c), strength: Math.max(...c) - Math.min(...c) });
/** Where a color stands on the color wheel, in degrees. */
function hue([r, g, b]) {
    const { high, strength } = range([r, g, b]);
    const sixth = high === r ? (g - b) / strength : high === g ? 2 + (b - r) / strength : 4 + (r - g) / strength;
    return (60 * sixth + 360) % 360;
}
const hueApart = (a, b) => Math.abs(((hue(a) - hue(b) + 540) % 360) - 180);
const apart = (a, b) => Math.max(...a.map((c, i) => Math.abs(c - b[i])));
const strongest = (pixels) => pixels.reduce((a, b) => (range(b).strength > range(a).strength ? b : a));
const darkest = (pixels) => pixels.reduce((a, b) => (range(b).high < range(a).high ? b : a));

// How far a color may be from what it should be. Light scales all three channels and so keeps the hue. Rounding and
// blending differ between engines by a few of 256 steps: 4 steps turn the hue of the weakest color here by 5°.
// The nearest paint of a clearly other hue is 12° away. Ground and background, which no light changes, are 25 apart.
const HUE = 8,
    FLAT = 6;

test('an unpainted face is white in front and blue-gray behind, and a painted one has the hue of its paint', {
    tag: '@core',
}, async ({ app, page }) => {
    await app.open();
    await app.box(8, 6, 4);
    const whites = await app.colors([
        [4, 0, 2],
        [8, 3, 2],
        [4, 3, 4],
    ]);
    for (const white of whites) {
        expect(range(white).strength, `front, side and top have no hue: ${white}`).toBeLessThan(FLAT);
        expect(range(white).low, `and are light: ${white}`).toBeGreaterThan(210);
    }
    await app.press('b');
    await page.click('[data-color="#c96f4a"]');
    await app.click([4, 0, 2]);
    await app.press('Space');
    await app.click([4, 3, 4]);
    await app.press('Delete'); // the open top shows the walls from behind
    const [paint, side, back] = await app.colors([
        [4, 0, 2],
        [8, 3, 2],
        [5, 6, 3],
    ]);
    expect(hueApart(paint, bytes('#c96f4a')), `the painted face is red-brown: ${paint}`).toBeLessThan(HUE);
    // the same place was white before, so that white is the light there; the next darker red-brown is 30 steps away
    const lit = bytes('#c96f4a').map((c) => Math.round((c * whites[0][0]) / 255));
    expect(apart(paint, lit), `and as light as its paint in that light, ${lit}: ${paint}`).toBeLessThan(10);
    expect(hueApart(back, bytes('#8fa2bc')), `the back of a wall is blue-gray: ${back}`).toBeLessThan(HUE);
    expect(range(back).strength, `clearly so: ${back}`).toBeGreaterThan(25);
    expect(range(side).low - range(back).high, `and darker than a front, ${side}`).toBeGreaterThan(30);
});

test('a solid casts its shadow on the ground, and one part of a building on another', { tag: '@core' }, async ({
    app,
}) => {
    await app.open('?sample');
    const [ground, shade, wall, under] = await app.colors([
        [18, -4, 0],
        [18, 6, 0],
        [15.7, 0, 5],
        [15.6, 0, 6.8],
    ]);
    for (const [name, lit, dark] of [
        ['ground', ground, shade],
        ['wall below the eaves', wall, under],
    ]) {
        const left = range(dark).high / range(lit).high;
        expect(left, `the ${name} is darker in the shadow: ${lit}, then ${dark}`).toBeLessThan(0.96);
        expect(left, `and still shows its color: ${lit}, then ${dark}`).toBeGreaterThan(0.7);
    }
    expect(
        range(shade).high / range(ground).high,
        `the shadow on the ground is plain to see: ${ground}, then ${shade}`,
    ).toBeLessThan(0.85);
});

test('edges are dark lines, the axes are red, green and blue, and ground and background differ', {
    tag: '@core',
}, async ({ app }) => {
    await app.open();
    await app.box(8, 6, 4);
    for (const edge of await app.colors(
        [
            [4, 0, 4],
            [8, 0, 2],
        ],
        { reach: 2, pick: darkest },
    ))
        expect(range(edge).high, `an edge between two white faces: ${edge}`).toBeLessThan(100);
    await app.view('front');
    const [ground, background] = await app.colors([
        [-1, -1, 0],
        [-1, 0, 5],
    ]);
    expect(apart(ground, bytes('#dcdfd6')), `the ground: ${ground}`).toBeLessThan(FLAT);
    expect(apart(background, bytes('#e8ecef')), `the background above it: ${background}`).toBeLessThan(FLAT);
    const line = { reach: 2, pick: strongest },
        [red, blue] = await app.colors(
            [
                [9, 0, 0],
                [0, 0, 5],
            ],
            line,
        );
    await app.view('top');
    const [green] = await app.colors([[0, 8, 0]], line);
    for (const [axis, seen, color] of [
        ['red', red, '#d92d20'],
        ['green', green, '#2e9e44'],
        ['blue', blue, '#2b6fdb'],
    ]) {
        expect(hueApart(seen, bytes(color)), `the ${axis} axis: ${seen}`).toBeLessThan(HUE);
        expect(range(seen).strength, `the ${axis} axis is no gray: ${seen}`).toBeGreaterThan(50);
    }
});

const AXES = { red: '#d92d20', green: '#2e9e44', blue: '#2b6fdb' };
/**
 * Demands each axis from edge to edge of the view: its color at every point of it that is on the canvas, at distances from
 * `from` that grow by 15% up to its end. Those of `inSight` must be there.
 */
async function expectWholeAxes(app, where, from = [0, 0, 0], inSight = Object.keys(AXES)) {
    const reaches = Array.from({ length: 96 }, (_, i) => 0.01 * 1.15 ** i).flatMap((t) => [t, -t]),
        on = Object.keys(AXES).flatMap((axis, i) =>
            reaches.map((t) => ({ axis, p: [0, 1, 2].map((k) => (k === i ? from[k] + t : 0)) })),
        ),
        [origin, ...at] = await app.screens([[0, 0, 0], ...on.map(({ p }) => p)]);
    // the three meet at the origin, where one hides the others
    const inView = on.filter((_, i) => at[i].onCanvas && Math.hypot(at[i].x - origin.x, at[i].y - origin.y) > 20);
    const seen = await app.colors(
        inView.map(({ p }) => p),
        { reach: 3, pick: strongest },
    );
    for (const [axis, color] of Object.entries(AXES)) {
        const along = inView.map(({ axis, p }, i) => ({ axis, p, seen: seen[i] })).filter((each) => each.axis === axis);
        if (inSight.includes(axis)) expect(along.length, `${where}, the ${axis} axis is in view`).toBeGreaterThan(5);
        // The negative half is paler, and a line between two rows of pixels gives each a part of its color. Ground and
        // background have a strength of 9 and 7, and other hues.
        const missing = along
            .filter(({ seen }) => range(seen).strength < 10 || hueApart(seen, bytes(color)) > 20)
            .map(({ p, seen }) => `${p.map((c) => c.toFixed(2))}: ${seen}`);
        expect(missing, `${where}, the ${axis} axis is drawn from edge to edge`).toEqual([]);
    }
}

test('the axes run through the whole view from far away, from above, from the side and in a wider window', {
    tag: '@core',
}, async ({ app }) => {
    await app.open();
    await app.lines([
        [
            [2, 3, 0],
            [10, 9, 4],
        ],
    ]);
    for (const view of ['top', 'right']) {
        await app.view(view);
        await expectWholeAxes(app, view);
    }
    await app.view('iso');
    for (let i = 0; i < 12; i++) await app.wheel([6, 6, 2], 240);
    await expectWholeAxes(app, 'far away');
    await app.page.setViewportSize({ width: 1800, height: 700 });
    await app.screen(); // the view follows with the next frame
    await expectWholeAxes(app, 'in a wider window');
});

test('the axes run through the whole view at every step closer', { tag: '@core' }, async ({ app }) => {
    await app.open();
    for (const [name, point, inSight] of /** @type {[string, number[], string[]?][]} */ ([
        ['the origin', [0, 0, 0]],
        ['the red axis', [6, 0, 0], ['red']],
    ])) {
        await app.view('iso');
        for (let steps = 3; steps <= 12; steps += 3) {
            for (let i = 0; i < 3; i++) await app.wheel(point, -240);
            await expectWholeAxes(app, `${steps} steps closer to ${name}`, point, inSight);
        }
    }
});

test('a white box is lit from above: the sun is on two walls, the other two are alike, and no face is washed out', async ({
    app,
}) => {
    await app.open();
    await app.box(8, 6, 4);
    const light = {};
    for (const [view, face] of Object.entries({
        front: [4, 0, 2],
        right: [8, 3, 2],
        back: [4, 6, 2],
        left: [0, 3, 2],
        top: [4, 3, 4],
    })) {
        await app.view(view);
        const [color] = await app.colors([face]);
        light[view] = range(color).high;
    }
    const seen = JSON.stringify(light);
    // the sun stands in the south-west and nearer to the south, so it is on the front and, at a slant, on the left
    expect(light.top, `the top is the lightest: ${seen}`).toBeGreaterThan(light.front + 10);
    expect(light.top, `and not clipped to full white: ${seen}`).toBeLessThan(254);
    expect(light.front, `the front is lighter than the left: ${seen}`).toBeGreaterThan(light.left + 2);
    expect(light.left, `which is lighter than the walls in the shade: ${seen}`).toBeGreaterThan(light.right + 5);
    expect(Math.abs(light.back - light.right), `and those are alike: ${seen}`).toBeLessThan(3);
});
