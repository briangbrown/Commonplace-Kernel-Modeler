// Accidental extension points: what a script can add or replace through window.plumbline today.
//   node probe-extend.mjs
import fs from 'node:fs';
import { open } from './browser.mjs';
const { page, close, at, errors } = await open({ query: '?empty' });
const out = {};
// 1. A command added to the exposed object, with a button that names it.
await page.evaluate(() => {
    window.__cmd = 0;
    plumbline.commands['my-export'] = () => { window.__cmd++; };
    const b = document.createElement('button'); b.id = 'my-btn'; b.dataset.cmd = 'my-export'; b.textContent = 'Mine';
    document.querySelector('#top').append(b);
});
await page.click('#my-btn');
out.addedCommandRanFromItsButton = await page.evaluate(() => window.__cmd);
// 2. infer replaced on the exposed object: do the built-in tools use the replacement?
await page.evaluate(() => { window.__inferCalls = 0; const orig = plumbline.infer; plumbline.infer = (...a) => { window.__inferCalls++; return orig(...a); }; });
await page.keyboard.press('l');
const p = await at([1, 1, 0]);
await page.mouse.move(p.x, p.y, { steps: 3 });
await page.mouse.click(p.x, p.y);
out.builtInToolCallsThroughReplacedInfer = await page.evaluate(() => ({ calls: window.__inferCalls, lineToolStarted: !!plumbline.tools.line.from }));
await page.keyboard.press('Escape');
// 3. A label chosen by the caller is shown to the user as the name of the undo step.
out.callerChosenLabel = await page.evaluate(async () => {
    const { ops, THREE } = plumbline;
    const r = await ops.rectangle([[0, 5, 0], [1, 5, 0], [1, 6, 0], [0, 6, 0]].map((a) => new THREE.Vector3(...a)));
    await ops.transform('Anything at all', { ids: r.faces }, new THREE.Matrix4().makeTranslation(0, 0, 1));
    return document.querySelector('#btn-undo').title;
});
// 4. Entering a group: there is no function for it on the object; the tests assign state.editInst.
out.enterGroupExposed = await page.evaluate(() => ({ enterGroup: typeof plumbline.enterGroup, exitGroup: typeof plumbline.exitGroup, viaCommand: typeof plumbline.commands['g-edit'], transact: typeof plumbline.transact, enqueue: typeof plumbline.enqueue, on: typeof plumbline.on, addEventListener: typeof plumbline.addEventListener }));
out.errors = errors;
await close();
fs.writeFileSync(new URL('./probe-extend.out.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
