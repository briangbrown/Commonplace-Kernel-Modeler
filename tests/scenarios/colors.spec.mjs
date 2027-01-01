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
