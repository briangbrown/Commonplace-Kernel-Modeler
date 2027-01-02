// An edit is for what the user saw when asking for it, and the tools let go of what an edit took away (D001-7).
// tests/core/targets.test.mjs asks the same of every operation, without a page.
import { App, expect, test } from './app.mjs';
import { kept, storeBox } from './stored.mjs';

const GROUP_GONE = 'That group no longer exists.';
const NOT_SHOWN =
    'Part of the model could not be shown. It is still there: save it, then reload the page. [Save a file]';
const apart = (a, b) => Math.max(...a.map((c, i) => Math.abs(c - b[i])));

/** Draws a box at the origin, and makes it a group that is selected. */
async function boxGroup(app, ...size) {
    await app.box(...size);
    await app.click([size[0] / 2, 0, size[2] / 2], { count: 3 });
    await app.press('g');
}
/** From now on the browser fails whenever the display copies a point with a coordinate of so many feet, until `repaired`. */
const failsToDraw = (page, feet) =>
    page.evaluate(
        (coordinate) => {
            const { set } = Float32Array.prototype;
            Float32Array.prototype.set = function (from, at) {
                if (Array.from(from).includes(coordinate)) throw new Error('no room to draw this');
                set.call(this, from, at);
            };
            document.addEventListener('repaired', () => (Float32Array.prototype.set = set));
        },
        Math.fround(feet * 0.3048),
    );
/**
 * Does something while the edit queue is held up, as a long export or a large file holds it up: the picture of the view
 * is not ready before it is done. The actions of `app` wait for the queue, so `act` uses the page.
 */
async function whileBusy(app, act) {
    await app.page.evaluate(() => {
        const { prototype } = HTMLCanvasElement,
            { toBlob } = prototype;
        prototype.toBlob = function (...args) {
            prototype.toBlob = toBlob;
            document.addEventListener('ready', () => toBlob.apply(this, args), { once: true });
        };
    });
    await app.page.click('[data-cmd="png"]');
    await act(app.page);
    await app.page.evaluate(() => document.dispatchEvent(new Event('ready')));
    await app.drawn();
}

test('a push inside a group that waits behind the erasure of that group is refused, and undo brings the group back whole', async ({
    app,
}) => {
    await app.open();
    await boxGroup(app, 4, 4, 4);
    const before = await app.contents(),
        { undo } = await app.session(),
        top = await app.at([2, 2, 4]);
    await whileBusy(app, async ({ keyboard, mouse }) => {
        await keyboard.press('Delete');
        await mouse.click(top.x, top.y, { clickCount: 2 });
        await keyboard.press('p');
        await mouse.click(top.x, top.y);
        await mouse.move(top.x, top.y - 60);
        await keyboard.type(`2'`);
        await keyboard.press('Enter');
    });
    expect(await app.session()).toMatchObject({
        undo: undo + 1,
        editing: null,
        selection: { faces: [], edges: [], instances: [] },
        status: { text: GROUP_GONE, error: true },
    });
    expect((await app.model()).groups).toEqual([]);
    await app.press('Control+z');
    expect(await app.contents()).toEqual(before);
});

test('a tool chosen while Follow Me works stays chosen', async ({ app }) => {
    await app.open();
    await app.lines([
        [
            [0, 0, 0],
            [0, 1, 0],
            [0, 1, 1],
            [0, 0, 1],
            [0, 0, 0],
        ],
        [
            [0, 0, 0],
            [10, 0, 0],
        ],
    ]);
    await app.view('fit');
    await app.click([5, 0, 0]);
    await app.press('w');
    const profile = await app.at([0, 0.5, 0.5]);
    await whileBusy(app, async ({ keyboard, mouse }) => {
        await mouse.click(profile.x, profile.y);
        await keyboard.press('r');
    });
    expect(await app.model()).toMatchObject({ solids: 1, groups: [] });
    expect((await app.session()).tool).toBe('rect');
});

test('a group that is made leaves what is selected in a group that was entered meanwhile', async ({ app }) => {
    await app.open();
    await boxGroup(app, 4, 4, 4);
    await app.press('m');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    await app.box(4, 4, 4);
    await app.press('Space');
    await app.click([2, 0, 2], { count: 3 });
    const inGroup = await app.at([12, 2, 4]),
        side = await app.at([12, 0, 2]);
    await whileBusy(app, async ({ keyboard, mouse }) => {
        await keyboard.press('g');
        await mouse.click(inGroup.x, inGroup.y, { clickCount: 2 });
        await mouse.click(side.x, side.y);
    });
    const { editing, selection } = await app.session();
    expect(editing).not.toBe(null);
    expect(selection).toEqual({ faces: [expect.any(String)], edges: [], instances: [] });
    const { faces, groups } = await app.model();
    expect([faces, groups.length], 'the group was made').toEqual([0, 2]);
});

test('after Delete, Scale shows no grips of what is gone, and scales what is chosen next', async ({ app }) => {
    await app.open();
    await boxGroup(app, 4, 4, 4);
    await app.box(4, 4, 2);
    await app.press('s');
    const grips = app.page.locator('.grip');
    await app.press('Escape');
    await app.click([2, 0, 3]);
    await expect(grips).toHaveCount(14);
    await app.press('Delete');
    await expect(grips).toHaveCount(0);
    expect((await app.model()).groups).toEqual([]);
    await app.click([2, 2, 2]);
    await expect(grips).not.toHaveCount(0);
});

test('after its path was erased, Follow Me asks for a path', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.lines([
        [
            [0, 8, 0],
            [10, 8, 0],
        ],
    ]);
    await app.view('fit');
    await app.click([5, 8, 0]);
    await app.press('w');
    expect(await app.status()).toBe('Path: 1 edge. Now click the profile face.');
    await app.press('Delete');
    const { undo } = await app.session();
    await app.click([2, 2, 4]);
    expect(await app.session()).toMatchObject({
        undo,
        status: { text: expect.stringMatching(/^Select the path first/), error: true },
    });
});

test('a move of a copy that a count replaced is refused, and adds no step', async ({ app }) => {
    await app.open();
    await boxGroup(app, 4, 4, 4);
    await app.press('m');
    await app.click([0, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    await app.press('Space', 'Escape');
    await app.view('fit');
    await app.press('m');
    await app.click([10, 0, 0]);
    await app.type('3x');
    const before = await app.contents(),
        { undo } = await app.session();
    expect((await app.model()).groups).toHaveLength(4);
    await app.click([10, 0, 4]);
    expect(await app.session()).toMatchObject({ undo, status: { text: GROUP_GONE, error: true } });
    expect(await app.contents()).toEqual(before);
});

test('a name that is too long is cut to what opens again, and the user is told', async ({ app, page }) => {
    await app.open();
    await boxGroup(app, 4, 4, 4);
    await page.fill('#group-name', 'W'.repeat(300));
    await page.press('#group-name', 'Enter');
    await app.drawn();
    expect(await app.status()).toBe('A name longer than 256 characters was cut.');
    expect((await app.model()).groups[0].name).toBe('W'.repeat(256));
    await expect(page.locator('#group-name')).toHaveValue('W'.repeat(256));
});

test('a part that cannot be drawn is left out and reported, the rest is drawn, and every edit still counts', async ({
    page,
    address,
    violations,
}) => {
    const app = new App(page, address, violations); // not the fixture, because this page must report errors
    await app.open();
    await boxGroup(app, 4, 4, 5);
    await app.press('m');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`10'`);
    await app.box(4, 4, 4);
    await app.press('Space');
    const SIDE = [2, 0, 2],
        GROUP = [12, 2, 5],
        GROUND = [2, -6, 0];
    const [top, side, group, ground] = await app.colors([[2, 2, 4], SIDE, GROUP, GROUND]);
    expect(apart(group, ground), `the group ${group} is seen before the ground ${ground}`).toBeGreaterThan(20);
    expect(await app.notices()).not.toContain(NOT_SHOWN);
    await failsToDraw(page, 5); // only the group is 5' high

    const { undo } = await app.session();
    await app.press('p');
    await app.click([2, 2, 4]);
    await app.nudge(0, -40);
    await app.type(`2'`);
    expect(await app.session()).toMatchObject({ undo: undo + 1, status: { text: '', error: false } });
    expect(await app.notices()).toContain(NOT_SHOWN);
    expect((await app.model()).volume).toBeCloseTo(96, 6);
    expect(await page.evaluate(() => plumbline.errors())).toEqual(['no room to draw this']);
    await app.press('Space');
    const [newTop, newSide, behind] = await app.colors([[2, 2, 6], SIDE, GROUP]);
    expect(apart(newTop, top), `the top of the box is drawn at its new height: ${newTop}, was ${top}`).toBeLessThan(6);
    expect(apart(newSide, side), `and so is its side: ${newSide}, was ${side}`).toBeLessThan(6);
    expect(apart(behind, ground), `the ground ${ground} is seen in the place of the group: ${behind}`).toBeLessThan(6);
    await app.click([2, 2, 6]);
    expect(await app.info(), 'the box can be picked there').toMatch(/^Face\|Area16\.00 ft²/);
    await app.click(GROUP);
    expect(await app.info(), 'the group cannot').toMatch(/^Model\|/);
    await app.command('stl');
    expect(await app.status()).toMatch(/^Part of the model could not be shown, and the STL file would lack it\./);

    await app.press('Control+z');
    expect(await app.session()).toMatchObject({ undo, status: { text: 'Undo: Push/Pull', error: false } });
    expect(await app.notices(), 'it lasts as long as the part is missing').toContain(NOT_SHOWN);
    expect((await app.model()).volume).toBeCloseTo(64, 6);
    await page.evaluate(() => document.dispatchEvent(new Event('repaired')));
    await app.press('Control+y');
    expect((await app.session()).status).toEqual({ text: 'Redo: Push/Pull', error: false });
    expect(await app.notices()).not.toContain(NOT_SHOWN);
    const [back] = await app.colors([GROUP]);
    expect(apart(back, group), `the group is back in the view: ${back}, was ${group}`).toBeLessThan(6);
    await app.click(GROUP);
    expect(await app.info()).toMatch(/^Group/);
});

test('an edit that cannot be drawn is stored like any other, and can be undone', async ({ page, address }) => {
    const app = new App(page, address); // not the fixture, because this page must report errors
    const box = await storeBox(app);
    const { undo } = await app.session();
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.nudge(0, -40);
    await failsToDraw(page, 5);
    await app.type(`2'`);
    await app.idle();
    expect(await page.evaluate(() => plumbline.errors())).toEqual(['no room to draw this']);
    const edited = await app.contents();
    expect(edited).not.toEqual(box);
    expect((await kept(app)).stored, 'stored').toEqual(edited);
    expect((await app.session()).undo).toBe(undo + 1);
    await app.press('Control+z');
    await app.idle();
    expect(await app.contents(), 'undone').toEqual(box);
    expect((await kept(app)).stored, 'and stored again').toEqual(box);
});

test('an edit whose words cannot be shown is made and stored like any other, and can be undone', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because this page must report errors
    const box = await storeBox(app);
    const { undo } = await app.session();
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.nudge(0, -40);
    const line = page.locator('#status');
    await line.evaluate((el) =>
        Object.defineProperty(el, 'textContent', {
            configurable: true,
            get: () => '',
            set() {
                throw new Error('no place for the words');
            },
        }),
    );
    await app.type(`2'`);
    await app.idle();
    expect(await page.evaluate(() => plumbline.errors())).toContain('no place for the words');
    const edited = await app.contents();
    expect(edited, 'made').not.toEqual(box);
    expect((await app.session()).undo).toBe(undo + 1);
    expect((await kept(app)).stored, 'stored').toEqual(edited);
    await line.evaluate((el) => delete (/** @type {any} */ (el).textContent));
    await app.press('Control+z');
    await app.idle();
    expect(await app.contents(), 'undone').toEqual(box);
    expect((await kept(app)).stored, 'and stored again').toEqual(box);
});

test('a preview that cannot be drawn does not keep the edit from being made', async ({ page, address }) => {
    const app = new App(page, address); // not the fixture, because this page must report errors
    await app.open();
    await app.box(4, 4, 4);
    await app.press('p');
    await app.click([2, 2, 4]);
    await page.evaluate(() => {
        const { set } = Float32Array.prototype;
        Float32Array.prototype.set = () => {
            throw new Error('no preview');
        };
        document.addEventListener('repaired', () => (Float32Array.prototype.set = set));
    });
    await app.nudge(0, -40);
    await expect.poll(() => page.evaluate(() => plumbline.errors())).toContain('no preview');
    await page.evaluate(() => document.dispatchEvent(new Event('repaired')));
    await app.type(`2'`);
    expect((await app.model()).volume).toBeCloseTo(96, 6);
    expect((await app.session()).status).toEqual({ text: '', error: false });
});
