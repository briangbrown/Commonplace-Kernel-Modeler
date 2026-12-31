// UI-driving helpers in the style of tests/acceptance.mjs (real mouse and keyboard events).
import { open as openPage } from './browser.mjs';
export const FT = 0.3048;
export const ft = (x, y, z) => [x * FT, y * FT, z * FT];
export async function open(opts) {
    const b = await openPage(opts);
    const { page } = b;
    const idle = () => page.evaluate(() => plumbline.idle());
    const at = b.at;
    const hover = async (p) => { const s = await at(p); await page.mouse.move(s.x, s.y, { steps: 4 }); await page.waitForTimeout(30); };
    const click = async (p, opts = {}) => { await hover(p); for (let i = 0; i < (opts.count || 1); i++) { await page.mouse.down(); await page.mouse.up(); } await idle(); };
    const key = (k) => page.keyboard.press(k);
    const type = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Enter'); await idle(); };
    const status = () => page.evaluate(() => document.querySelector('#status').textContent);
    const stats = (which) => page.evaluate((w) => plumbline.stats(w === undefined ? plumbline.doc.root : plumbline.defOf(plumbline.doc.insts[w]).part), which);
    const labels = () => page.evaluate(() => ({ undo: plumbline.history.undo.map((t) => t.label), redo: plumbline.history.redo.map((t) => t.label) }));
    const fit = () => page.evaluate(() => plumbline.zoomFit());
    async function boxFromOrigin(w, d, h) {
        await key('r'); await click([0, 0, 0]); await hover(ft(w / 3, d / 3, 0)); await type(`${w}',${d}'`); await fit();
        await key('p'); await click(ft(w / 2, d / 2, 0));
        const s = await at(ft(w / 2, d / 2, 0)); await page.mouse.move(s.x, s.y - 70, { steps: 4 }); await type(`${h}'`); await fit();
    }
    return { ...b, idle, hover, click, key, type, status, stats, labels, fit, boxFromOrigin };
}
