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

test('a window takes the groups inside it, or to the left those that it touches', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    // moved, so that a window that looks for the group where it was drawn misses it
    await app.press('Control+a', 'g', 'm');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`6'`);
    await app.press('Space');
    await app.view('top');
    const taken = async (from, to) => {
        await app.drag(from, to);
        const { instances } = (await app.session()).selection;
        await app.press('Escape');
        return instances.length;
    };
    expect(await taken([5, -1, 0], [13, 4.5, 3]), 'to the right, around all of it').toBe(1);
    expect(await taken([5, -1, 0], [9, 4.5, 3]), 'to the right, around half of it').toBe(0);
    expect(await taken([9.5, -1, 0], [8.5, 4.5, 3]), 'to the left, across it').toBe(1);
    expect(await taken([13.5, -1, 0], [13, 4.5, 0]), 'to the left, beside it').toBe(0);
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

/** The canvas loses the pointer at its next move, as when the browser or the system takes it. */
const loseThePointer = (page) =>
    page.evaluate(() => {
        const canvas = document.querySelector('#view canvas');
        const lose = (/** @type {PointerEvent} */ e) => canvas.releasePointerCapture(e.pointerId);
        canvas.addEventListener('pointermove', lose, { once: true });
    });

test('a window and a door drawn on a wall, double-clicked and deleted, leave the wall whole', async ({ app }) => {
    await app.open();
    await app.box(10, 6, 8);
    const counts = async () => {
        const { faces, edges, solids, open } = await app.model();
        return { faces, edges, solids, open };
    };
    const box = await counts();
    for (const [what, from, to] of [
        ['window', [3, 0, 3], [6, 0, 6]],
        ['door', [4, 0, 0], [7, 0, 7]],
    ]) {
        await app.press('r');
        await app.click(from);
        await app.click(to);
        expect((await counts()).faces, `the ${what} is drawn`).toBe(box.faces + 1);
        await app.press('Space');
        await app.click([5, 0, 4], { count: 2 });
        const { faces, edges } = (await app.session()).selection;
        expect([faces.length, edges.length], `the ${what} and its outline are selected`).toEqual([1, 4]);
        await app.press('Delete');
        expect(await counts(), `without the ${what}`).toEqual(box);
    }
});

test('a window goes away when the canvas loses the pointer, and selects nothing', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.view('top');
    await app.click([3, 2, 3]);
    const { selection } = await app.session(),
        marquee = page.locator('#marquee'),
        { x, y } = await app.at([-1, -1, 0]),
        inside = await app.at([5, 3, 3]);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y - 40, { steps: 2 });
    await expect(marquee).toBeVisible();
    await loseThePointer(page);
    await page.mouse.move(inside.x, inside.y, { steps: 3 });
    await expect(marquee).toBeHidden();
    await page.mouse.up();
    await app.drawn();
    expect((await app.session()).selection).toEqual(selection);
    await page.mouse.move(x, y, { steps: 3 });
    await expect(marquee, 'it does not follow the pointer either').toBeHidden();
    await app.drag([-1, -1, 0], [5, 3, 3]);
    expect((await app.session()).selection, 'the next window works').not.toEqual(selection);
});

test('a press that the canvas loses does not count as the first click of a double-click', async ({ app, page }) => {
    await app.open('?sample');
    const roof = (await app.model()).groups.find((g) => g.name === 'Roof');
    const { x, y } = await app.at([8, 2, 10.2]);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await loseThePointer(page);
    await page.mouse.move(x + 1, y);
    await page.mouse.up();
    await page.mouse.down();
    await page.mouse.up();
    await app.drawn();
    expect(await app.session()).toMatchObject({ editing: null, selection: { instances: [roof?.id] } });
});

test('when the canvas loses the pointer while it turns the view, the view stops, and a line goes on', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('l');
    await app.click([0, 0, 3]);
    const { x, y } = await app.at([3, 2, 3]);
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 30, y);
    await loseThePointer(page);
    await page.mouse.move(x + 40, y);
    await app.drawn();
    const turned = await app.screenOf([6, 4, 3]);
    await page.mouse.move(x + 90, y, { steps: 3 });
    await app.drawn();
    expect(await app.screenOf([6, 4, 3])).toEqual(turned);
    await page.mouse.up({ button: 'right' });
    await app.click([6, 4, 3]);
    expect(await app.model(), 'the top is cut in two').toMatchObject({ faces: 7, edges: 13 });
});

test('two quick clicks are a double-click, however long the work on the first one takes', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'Escape');
    await page.evaluate(
        ({ x, y }) => {
            const clicks = ['pointerdown', 'pointerup', 'pointerdown', 'pointerup'].map(
                (type) => new PointerEvent(type, { clientX: x, clientY: y, pointerType: 'mouse' }),
            );
            for (const [i, event] of clicks.entries()) {
                // the work, as a slow computer has it: the browser holds back the second click meanwhile
                for (const end = performance.now() + 400; i === 2 && performance.now() < end; );
                document.querySelector('#view canvas').dispatchEvent(event);
            }
        },
        await app.at([3, 2, 3]),
    );
    await app.drawn();
    expect((await app.session()).editing, 'inside the group').not.toBeNull();
});

const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a, b) => Math.max(...a.map((c, i) => Math.abs(c - b[i])));
/** All pixels around each of some points: more than the 10 by 5 pixels after which the dots of a selected face repeat. */
const around = (app, points) => app.colors(points, { reach: 6, pick: (pixels) => pixels });
/** How many of some pixels have a color, give or take what engines differ by. */
const count = (pixels, color) => pixels.filter((p) => apart(p, color) < 6).length;

test('a selected face shows its own color between blue dots, and never the color of a back side', async ({
    app,
    page,
}) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('b');
    await page.click('[data-color="#c96f4a"]');
    await app.click([6, 2, 1.5]);
    await app.press('Space');
    const faces = { 'white in the sun': [3, 2, 3], 'white at a slant': [3, 0, 1.5], painted: [6, 2, 1.5] };
    const places = Object.values(faces),
        plain = await app.colors(places);
    for (const [i, name] of Object.keys(faces).entries()) {
        await app.click(places[i]);
        const pixels = (await around(app, places))[i];
        expect(count(pixels, plain[i]) / pixels.length, `${name}: most of the face as it was`).toBeGreaterThan(0.5);
        const dots = pixels.filter(([r, , b]) => b > r + 70 && r < 140).length / pixels.length;
        expect(dots, `${name}: and dots on it`).toBeGreaterThan(0.02);
        expect(dots, `${name}: which leave it in sight`).toBeLessThan(0.3);
        expect(count(pixels, bytes('#8fa2bc')), `${name}: nothing looks like a back side`).toBe(0);
    }
});
