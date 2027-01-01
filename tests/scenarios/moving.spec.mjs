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
