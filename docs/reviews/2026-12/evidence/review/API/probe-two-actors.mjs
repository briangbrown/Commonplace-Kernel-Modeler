// A person and a script share one undo list. The Push/Pull tool decides that a typed distance
// "replaces the last push" by looking at the label of the newest undo step (app.js:1835).
// What happens when a script's push lands between the person's push and the typed correction?
//   node probe-two-actors.mjs
import fs from 'node:fs';
import { open } from './browser.mjs';
const { page, close, at, errors } = await open({ query: '?empty' });
const vols = () => page.evaluate(() => { const q = plumbline.doc.root.q; return q.bodies().map((b) => +q.massProperties({ faceIds: b.faceIds }).volume.toFixed(3)).sort((a, b) => b - a); });
const out = {};
const ids = await page.evaluate(async () => {
    const { ops, THREE, doc } = plumbline;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const a = await ops.rectangle([V(0, 0, 0), V(4, 0, 0), V(4, 3, 0), V(0, 3, 0)]); await ops.push(a.faces[0], 2.5);      // the person's box: 30 m3
    const b = await ops.rectangle([V(6, 0, 0), V(8, 0, 0), V(8, 2, 0), V(6, 2, 0)]); await ops.push(b.faces[0], 1);        // the script's box: 4 m3
    plumbline.zoomFit();
    return { personTop: a.faces[0], scriptTop: b.faces[0] };
});
out.start = await vols();
// The person: Push/Pull tool, click the top of the first box, move up, click.
await page.keyboard.press('p');
const p = await at([2, 1.5, 2.5]);
await page.mouse.move(p.x, p.y, { steps: 2 });
await page.mouse.click(p.x, p.y);
await page.mouse.move(p.x, p.y - 60, { steps: 4 });
await page.mouse.click(p.x, p.y - 60);
await page.evaluate(() => plumbline.idle());
out.afterPersonPush = await vols();
// The script: one push on the other box.
await page.evaluate((id) => plumbline.ops.push(id, 0.5), ids.scriptTop);
out.afterScriptPush = await vols();
out.undoLabels = await page.evaluate(() => plumbline.history.undo.map((t) => t.label));
// The person types a corrected distance for their push.
await page.keyboard.type('1m'); await page.keyboard.press('Enter');
await page.evaluate(() => plumbline.idle());
out.afterTypedCorrection = await vols();
out.undoLabelsAfter = await page.evaluate(() => plumbline.history.undo.map((t) => t.label));
out.status = await page.evaluate(() => document.querySelector('#status').textContent);
out.errors = errors;
await close();
fs.writeFileSync(new URL('./probe-two-actors.out.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
