// What the cursor snaps to, and the label that says so.
import { expect, FT, test } from './app.mjs';

test('inference labels: Endpoint, Midpoint, On Edge, On Face', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('l');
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
    expect(labels).toEqual(['Endpoint', 'Midpoint', 'On Edge', 'On Face']);
    await app.hover([0, 4, 0]); // a corner hidden behind the box
    expect(await app.snap(), 'a corner hidden behind a face is skipped').toBe('On Face');
});

test('a line finds the axes, and the level of a point it rested on', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('l');
    await app.click([0, 0, 3]);
    await app.hover([0, 0, 4.5]);
    expect(await app.snap(), 'rubber line snaps to the blue axis').toBe('On Blue Axis');
    await app.press('Escape');
    // rest on a corner to remember it, then a vertical line from elsewhere finds its level
    await app.hover([6, 0, 3]);
    await app.idle();
    await app.click([3, -1, 0]);
    await app.hover([3, -1, 2]);
    await app.page.keyboard.down('Shift');
    await app.hover([4, -1.5, 2.4]);
    const held = await app.snap();
    await app.page.keyboard.up('Shift');
    expect(held, 'holding Shift keeps the axis the line is on').toBe('On Blue Axis (locked)');
    await app.hover([3, -1, 3.02]);
    const wording = 'resting on a point remembers it: "Level with Point" on the blue axis';
    expect(await app.snap(), wording).toBe('Level with Point');
    await app.click([3, -1, 3.02]);
    const [{ q }] = await app.parts();
    const top = q
        .vertexIds()
        .map((v) => q.position(v).map((c) => c / FT))
        .filter(([x, y]) => Math.abs(x - 3) < 0.05 && Math.abs(y + 1) < 0.05)
        .map((p) => p[2])
        .sort((a, b) => a - b);
    expect(top, wording).toHaveLength(2);
    expect(top[1], wording).toBeCloseTo(3, 9);
});

test('the second point of a rectangle turns it upright when it snaps to a point above the ground', async ({ app }) => {
    await app.open();
    await app.lines([
        [
            [6, 0, 0],
            [6, 0, 3],
        ],
    ]);
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([6, 0, 3]);
    await app.click([5, -3, 0]); // far on the screen from each axis through the corner, which may be remembered by now
    let { faces, box } = await app.model();
    expect([faces, Math.round(box[1])], 'back on the ground, it lies there').toEqual([1, -3]);
    await app.press('Control+z');
    await app.click([0, 0, 0]);
    await app.click([6, 0, 3]);
    ({ faces, box } = await app.model());
    expect([faces, box.map((c) => +c.toFixed(6) + 0)], 'it stands up').toEqual([1, [0, 0, 0, 6, 0, 3]]);
});
