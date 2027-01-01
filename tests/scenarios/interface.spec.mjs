// The panels, the themes, the keyboard and where it goes.
import { addressOf, expect, test } from './app.mjs';

test('info panel: a flat face, a curved wall and an arc', async ({ app }) => {
    await app.open();
    await app.halfCylinder(2, 3);
    await app.click([2, 0, 1.5]);
    expect(await app.info(), 'info panel: area and unroll for a face').toMatch(
        /^Face\|Area12\.00 ft².*Unrolls flatyes/,
    );
    await app.view('back');
    await app.click([2, 2, 1.5]);
    await app.view('iso');
    expect(await app.info(), 'a curved wall is reported as unrolling flat').toMatch(
        /^Face\|(?!.*Surfaceflat).*Unrolls flatyes/,
    );
    await app.click([2, 2, 3]); // the arc edge at the top
    expect(await app.info(), 'info panel: radius and length for an arc').toMatch(/^Arc\|Length6' 3 3\/8"Radius2'/);
});

test('interface chrome follows light and dark themes', async ({ app, page }) => {
    await app.open();
    const colors = [];
    for (const theme of ['dark', 'light']) {
        await page.selectOption('#theme', theme);
        colors.push(await page.evaluate(() => getComputedStyle(document.querySelector('#top')).backgroundColor));
    }
    expect(colors[0]).not.toBe(colors[1]);
});

test('keyboard: a key for each tool, a box for typed text, and commands', { tag: '@core' }, async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    const keys = {
        l: 'line',
        r: 'rect',
        c: 'circle',
        a: 'arc',
        p: 'push',
        m: 'move',
        q: 'rotate',
        s: 'scale',
        f: 'offset',
        w: 'follow',
        e: 'eraser',
        b: 'paint',
        t: 'tape',
        o: 'orbit',
        h: 'pan',
        Space: 'select',
    };
    const tools = {};
    for (const k of Object.keys(keys)) {
        await app.press(k);
        tools[k] = (await app.session()).tool;
    }
    expect(tools, 'each key picks its tool').toEqual(keys);
    await app.press('t', 'Escape');
    expect((await app.session()).tool, 'Escape returns to Select').toBe('select');
    const box = page.locator('#vcb');
    await app.press('l');
    await app.click([0, 0, 3]);
    await app.press('1', '2', 'Backspace');
    await expect(box, 'typed text shows, and Backspace takes back one letter').toHaveText('1');
    await app.press('Escape');
    await expect(box, 'Escape clears it').toHaveText('');
    await app.press('Escape', 'Space');
    await app.press('Control+a');
    expect((await app.session()).selection.faces, 'Ctrl+A selects everything').toHaveLength(6);
    await app.press('Delete');
    expect((await app.model()).faces, 'Delete erases it').toBe(0);
    await app.press('Control+z');
    expect((await app.model()).faces, 'Ctrl+Z undoes').toBe(6);
    await app.press('Control+y');
    expect((await app.model()).faces, 'Ctrl+Y redoes').toBe(0);
});

test('focus: after a button or a list the keys go to the model again, and in a text box they do not', {
    tag: '@core',
}, async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    const tool = async () => (await app.session()).tool,
        canvas = page.locator('#view canvas');
    await page.click('[data-tool="rect"]');
    expect(await tool()).toBe('rect');
    await expect(canvas, 'the model has the focus after a button').toBeFocused();
    await app.press('Space');
    expect(await tool(), 'Space after a tool button').toBe('select');
    await app.command('view-top');
    await app.press('l');
    expect(await tool(), 'a letter after a command button').toBe('line');
    await page.focus('#units'); // as a hand does: selectOption leaves the focus where it is
    await page.selectOption('#units', 'm');
    await app.press('m');
    expect(await tool(), 'a letter after a list').toBe('move');
    expect((await app.session()).units, 'and leaves the list alone').toBe('m');
    await expect(canvas, 'the model has the focus after a list').toBeFocused();
    await app.press('Control+a', 'g');
    await page.fill('#group-name', '');
    await app.type('Tall shed');
    expect(
        (await app.model()).groups.map((g) => g.name),
        'letters in the name box rename the group',
    ).toEqual(['Tall shed']);
    expect(await tool(), 'and pick no tool').toBe('move');
    await app.press('p');
    expect(await tool(), 'Enter gives the keys back').toBe('push');
});

/** Notes in the page, one after another, each frame that the page draws and each new text of the info panel. `openNoting` adds the measuring. */
function noteFrames() {
    const noted = [];
    Object.assign(window, { noted });
    const ask = window.requestAnimationFrame;
    window.requestAnimationFrame = (draw) =>
        ask.call(window, (time) => {
            draw(time);
            noted.push('a frame');
        });
    document.addEventListener('DOMContentLoaded', () =>
        new MutationObserver(() => noted.push(document.querySelector('#info').textContent)).observe(
            document.querySelector('#info'),
            { subtree: true, childList: true, characterData: true },
        ),
    );
}
/** Opens Plumbline with `noteFrames`, and with a kernel that notes when it measures a volume or an area. */
async function openNoting(app) {
    await app.page.addInitScript(noteFrames);
    await app.page.route(addressOf('kernel.js'), (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `
        export * from '${route.request().url()}?whole';
        import * as kernel from '${route.request().url()}?whole';
        export const query = (model) => {
            const q = kernel.query(model), { massProperties } = Object.getPrototypeOf(q);
            q.massProperties = (...given) => { window.noted.push('measured'); return massProperties.apply(q, given); };
            return q;
        };`,
        }),
    );
    await app.open();
}
test('info panel: an edit is shown first, and then its volume', async ({ app, page }) => {
    await openNoting(app);
    await app.box(6, 4, 3);
    const during = async (act) => {
        await page.evaluate('noted.length = 0');
        await act();
        return /** @type {string[]} */ (await page.evaluate('noted'))
            .map((n) => n.match(/Volume(…|[\d.]+ ft³)/)?.[1] ?? n)
            .join(', ');
    };
    await app.press('p');
    await app.click([3, 2, 3]);
    await app.nudge(0, -40);
    await page.keyboard.type(`1'`);
    const push = () => app.press('Enter'),
        undo = () => app.press('Control+z'),
        group = () => app.press('Space', 'Control+a', 'g');
    for (const [act, volume] of /** @type {[() => Promise<void>, string][]} */ ([
        [push, '96.00 ft³'],
        [undo, '72.00 ft³'],
        [group, '72.00 ft³'],
    ])) {
        const noted = await during(act);
        expect(noted).toMatch(new RegExp(`…(, a frame)+, measured, ${volume}$`));
        expect(noted.replace(/…(, a frame)+, measured/g, ''), 'nothing is measured earlier').not.toContain('measured');
    }
    await page.selectOption('#units', 'm');
    await app.drawn();
    expect(await app.info(), 'a change that draws nothing').toContain('Volume2.039 m³');
});
