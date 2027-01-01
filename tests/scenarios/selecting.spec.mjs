// Selecting by a window, and what happens to the faces selected or painted.
import { expect, test } from './app.mjs';

test('drag right selects what is inside; drag left what is crossed', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.view('top');
    // from below the notice that this tab is not saved
    const view = await page.locator('#view').boundingBox(),
        x0 = view.x + 12,
        y0 = view.y + 60,
        x1 = view.x + view.width - 12,
        y1 = view.y + view.height - 12;
    /** @type {(from: [number, number], to: [number, number]) => Promise<any>} */
    const picked = async (from, to) => {
        await page.mouse.move(...from);
        await page.mouse.down();
        await page.mouse.move(...to, { steps: 6 });
        await page.mouse.up();
        const { faces, edges } = (await app.session()).selection;
        await app.press('Escape');
        return [faces.length, edges.length];
    };
    expect(await picked([x0, y0], [x1, y1]), 'drag right selects what is inside').toEqual([6, 12]);
    const [faces, edges] = await picked([x1, (y0 + y1) / 2], [(x0 + x1) / 2, (y0 + y1) / 2 + 3]);
    expect(faces, 'drag left what is crossed').toBeGreaterThan(0);
    expect(faces, 'drag left what is crossed').toBeLessThan(7);
    expect(edges, 'drag left what is crossed').toBeGreaterThan(0);
    expect(edges, 'drag left what is crossed').toBeLessThan(12);
});

test('a painted face that is split keeps its paint on both halves', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('b');
    await app.click([1.5, 0, 1.5]);
    await app.press('l');
    await app.click([3, 0, 0]);
    await app.click([3, 0, 3]);
    const [{ q, colors }] = await app.parts();
    const halves = q
        .faceIds()
        .filter((f) => q.face(f).normal[1] < -0.9)
        .map((f) => colors.get(f) ?? 'none');
    expect(halves).toEqual(['#c96f4a', '#c96f4a']);
});

test('Delete erases the selected face', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.click([3, 2, 3]);
    await app.press('Delete');
    expect(await app.model()).toMatchObject({ faces: 5, edges: 12, solids: 0, open: 1 });
});
