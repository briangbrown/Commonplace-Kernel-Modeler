// Copies by Move, and turns by the pointer.
import { expect, test } from './app.mjs';

test('Option + Move copies loose geometry into a group; the original stays', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 4);
    await app.click([3, 0, 2], { count: 3 });
    await app.press('m');
    await app.click([0, 0, 0], { hold: 'Alt' });
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    const m = await app.model();
    expect(m.groups).toHaveLength(1);
    expect(m.groups[0].volume).toBeCloseTo(96, 2);
    expect(m.groups[0].box[0]).toBeCloseTo(10, 2);
    expect(m.volume).toBeCloseTo(96, 2);
    await app.type('/2');
    expect(
        (await app.model()).groups.map((g) => +g.box[0].toFixed(4)),
        '/2 divides the copy distance',
    ).toEqual([5, 10]);
});

test('a turn by the pointer to 62° snaps to 60°', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 2);
    await app.click([1.5, 0, 1], { count: 3 });
    await app.press('g');
    await app.view('top');
    await app.press('q');
    await app.click([0, 0, 0]);
    await app.click([6.2, 0, 0]);
    await app.click([6.2 * Math.cos((62 * Math.PI) / 180), 6.2 * Math.sin((62 * Math.PI) / 180), 0]);
    const { matrix } = (await app.model()).groups[0];
    expect((Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI).toBeCloseTo(60, 6);
});

/** Everything around a model point, as the user sees it. */
const around = async (app, p) => (await app.colors([p], { reach: 8, pick: (pixels) => pixels }))[0];
/** For each column of a patch of 17 by 17 pixels that has the blue of a selected edge: in how many of its pixels. */
const blueColumns = (pixels) =>
    Array.from({ length: 17 }, (_, x) =>
        pixels.filter((p, i) => i % 17 === x && [29, 91, 234].every((c, k) => Math.abs(p[k] - c) < 6)),
    )
        .map((blue) => blue.length)
        .filter(Boolean);
/** The blue of the box around a selected group. No edge, axis or ground near it has so much of it. */
const isMark = ([r, , b]) => b > 200 && r < 110;

test('a selected face keeps its marks while another box is pushed, and after it', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    for (let i = 0; i < 3; i++) await app.wheel([2, 2, 4], 240);
    await app.press('r');
    await app.click([8, 0, 0]);
    await app.hover([9, 1, 0]);
    await app.type(`4',4'`);
    await app.press('p');
    await app.click([10, 2, 0]);
    await app.nudge(0, -40);
    await app.type(`2'`);
    await app.press('Space', 'Escape');
    const FACE = [2, 2, 4],
        PUSHED = [10, 2, 2];
    const plain = await around(app, FACE);
    await app.click(FACE);
    const marked = await around(app, FACE);
    expect(marked).not.toEqual(plain);
    await app.press('p');
    await app.click(PUSHED);
    const before = await around(app, [10, 0, 2.5]);
    await app.hover([10, 2, 4]);
    expect(await around(app, [10, 0, 2.5]), 'the preview is drawn').not.toEqual(before);
    expect(await around(app, FACE), 'while the other box is pushed').toEqual(marked);
    await app.click([10, 2, 4]);
    expect((await app.model()).volume).toBeGreaterThan(97);
    expect(await around(app, FACE), 'after the push').toEqual(marked);
});

test('the marks of a selected face and its edges move with them, and go back when the move is given up', async ({
    app,
}) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.view('front');
    await app.click([2, 0, 2], { count: 2 });
    const marks = (pixels) => pixels.filter(([r, , b]) => b > r + 70 && r < 140).length;
    const inside = [3.5, 0, 2],
        beside = [5, 0, 2];
    const seen = async () => [marks(await around(app, inside)) > 5, marks(await around(app, beside)) > 5];
    const edges = async () => [blueColumns(await around(app, [4, 0, 2])), blueColumns(await around(app, [6, 0, 2]))];
    expect(await seen(), 'on the face, and not beside it').toEqual([true, false]);
    const [side, none] = await edges();
    expect(side.length, 'its right edge is a line').toBeGreaterThan(1);
    expect(side, 'which no dot interrupts').toEqual(side.map(() => 17));
    expect(none).toEqual([]);
    await app.press('m');
    await app.click([0, 0, 4]);
    await app.press('ArrowRight');
    await app.hover([2, 0, 4]);
    expect(await seen(), 'on the face as it is drawn').toEqual([true, true]);
    expect(
        (await edges()).map((e) => e.length > 1),
        'and on its edge as it is drawn',
    ).toEqual([false, true]);
    await app.press('Escape');
    expect(await seen(), 'on the face of the model again').toEqual([true, false]);
    expect(await edges(), 'and on its edge').toEqual([side, none]);
});

test('a selected group that is dragged takes its box along', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    for (let i = 0; i < 3; i++) await app.wheel([2, 2, 4], 240);
    await app.press('Control+a', 'g');
    const marked = async (p) => (await around(app, p)).some(isMark);
    expect(await marked([4, 0, 2]), 'the box of the group that is selected').toBe(true);
    await app.press('m');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([6, 0, 0]);
    expect(await marked([10, 0, 2]), 'around the group as it is drawn').toBe(true);
    expect(await marked([4, 0, 2]), 'and no longer where it was').toBe(false);
    await app.press('Escape');
    expect(await marked([4, 0, 2]), 'back at the group of the model').toBe(true);
    expect(await marked([10, 0, 2])).toBe(false);
});
