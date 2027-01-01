// What the scenarios about saving share: the model that the browser keeps, and a browser without room for it.
import { expect } from './app.mjs';

export const KEY = 'plumbline.autosave.v1';
export const plain = (text) => text && JSON.parse(text);
export const storedText = (app) => app.page.evaluate((key) => localStorage.getItem(key), KEY);
/** What the browser keeps: the stored model and the previous copy, as `app.contents()` gives a model, and the record about them. */
export async function kept(app) {
    const [stored, previous, meta] = await app.page.evaluate(
        (key) => ['', '.previous', '.meta'].map((end) => localStorage.getItem(key + end)),
        KEY,
    );
    return { stored: plain(stored), previous: plain(previous), meta: JSON.parse(meta) };
}
/** What the notice bar says about saving, with its buttons: '' while this tab is saved. */
export const warning = async (app) => (await app.notices()).join('\n');
/** Takes storage off, as an init script. */
export const storageOff = () =>
    Object.defineProperty(window, 'localStorage', {
        get() {
            throw new DOMException('Access is denied.', 'SecurityError');
        },
    });
/** Set-up: a box was drawn at the plain address, and stored. Answers with it. */
export async function storeBox(app) {
    await app.open('');
    await app.command('new');
    await app.box(6, 4, 3);
    await app.idle();
    const box = await app.contents();
    expect((await kept(app)).stored, 'the box is stored').toEqual(box);
    expect(await warning(app), 'a tab that is saved says nothing').toBe('');
    return box;
}
export const line = (app, y = 6) =>
    app.lines([
        [
            [0, y, 0],
            [5, y, 0],
        ],
    ]);
/** Opens a file that holds a model, and waits for the message that says so. */
export async function openFile(app, contents) {
    await app.openFile({
        name: 'other.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(contents)),
    });
    await expect.poll(() => app.status()).toBe('Opened.');
}
/** Uses up the room that storage has left, except for `room` characters. */
export const fill = (app, room = 0) =>
    app.page.evaluate((room) => {
        localStorage.setItem('spare', 'x'.repeat(room));
        for (let i = 0, s = 'x'.repeat(2 ** 22); s; i++)
            try {
                localStorage.setItem(`filler${i}`, s);
            } catch {
                s = s.slice(0, s.length >> 1);
            }
        localStorage.removeItem('spare');
    }, room);
export const free = (app) =>
    app.page.evaluate(() => {
        for (const k of Object.keys(localStorage)) if (k.startsWith('filler')) localStorage.removeItem(k);
    });
/**
 * Leaves a page as a user does, after a key press, without which a browser never asks. True when it asks whether to
 * leave; the tab stays open then. WebKit closes a tab without asking when the page does not answer within 50 ms, which
 * a slow machine does not always do (docs/limitations/live/busy-tab-closes-without-asking.md), so there this reloads
 * the page: for that, WebKit waits.
 */
export async function asks({ page }) {
    const reloads = page.context().browser().browserType().name() === 'webkit';
    await page.keyboard.press('t');
    const asked = new Promise((done) =>
        page.once('dialog', async (d) => {
            await d.dismiss();
            done(d.type() === 'beforeunload');
        }),
    );
    const gone = page.waitForEvent(reloads ? 'framenavigated' : 'close', { timeout: 0 }).then(
        () => false,
        () => false,
    );
    if (reloads)
        page.reload().catch(() => {}); // it never ends when the user stays
    else await page.close({ runBeforeUnload: true });
    const answer = await Promise.race([asked, gone]);
    if (reloads && !answer) await page.close();
    return answer;
}
