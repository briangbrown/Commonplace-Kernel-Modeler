// Pictures of the backdrop in perspective, in two-point perspective and in parallel projection, with a cellar that the
// application's own tools draw. Run: node ground-views.mjs <dist of a built copy> <folder for the pictures>.
import fs from 'node:fs';
import path from 'node:path';
import { open } from './ground-site.mjs';

const DEGREE = Math.PI / 180;
/** From a place, looking at a point. */
const from = (pos, to) => {
    const d = to.map((v, i) => v - pos[i]);
    return [pos, Math.atan2(d[1], d[0]), -Math.asin(d[2] / Math.hypot(...d))];
};
/** From 22 m away, looking at the house and down by a tilt. */
const tilted = (tilt) => {
    const to = [4, -3, 1.4],
        flat = 22 * Math.cos(tilt * DEGREE),
        yaw = 55 * DEGREE;
    return from([to[0] - flat * Math.cos(yaw), to[1] - flat * Math.sin(yaw), to[2] + 22 * Math.sin(tilt * DEGREE)], to);
};
const site = await open(process.argv[2]),
    { page } = site;
await site.picture(...from([4, -24, 16], [4, -5, 0]));
const box = await page.locator('#view canvas').boundingBox(),
    at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
// a cellar beside the house: a rectangle on the ground, pushed down
await page.keyboard.press('r');
await page.mouse.click(...at(0.35, 0.72));
await page.mouse.move(...at(0.6, 0.5), { steps: 5 });
await page.keyboard.type('6m,4m');
await page.keyboard.press('Enter');
await page.waitForTimeout(600);
await page.keyboard.press('p');
await page.mouse.move(...at(0.42, 0.65), { steps: 4 });
await page.mouse.click(...at(0.42, 0.65));
await page.mouse.move(...at(0.42, 0.78), { steps: 6 });
await page.waitForTimeout(400);
await page.keyboard.type('2.6m');
await page.keyboard.press('Enter');
await page.waitForTimeout(900);
await page.keyboard.press(' ');
await page.mouse.move(...at(0.05, 0.05));

const hill = from([-13, -22, 7], [4, -2, 1.2]);
for (const [name, view] of Object.entries({
    'perspective-hill': hill,
    'perspective-eye-level': from([-11, -18, 1.7], [4, -2, 1.7]),
    'perspective-above': from([-8, -18, 19], [4, -3, 0]),
    'perspective-under-the-ground': from([-9, -17, -4], [4, -3, 1]),
    'perspective-1-km': from([-500, -800, 320], [0, 0, 0]),
    'perspective-5-km': from([-2500, -3900, 1500], [0, 0, 0]),
    'two-point-hill': [...hill, 'two-point'],
    'two-point-20-degrees': [...tilted(19.5), 'two-point'],
    'two-point-30-degrees': [...tilted(30), 'two-point'],
    'two-point-45-degrees': [...tilted(45), 'two-point'],
    'two-point-60-degrees': [...tilted(60), 'two-point'],
    'parallel-hill': [...hill, 18],
    'parallel-front': [[4, -60, 1.5], Math.PI / 2, 0, 14],
    'parallel-front-half-a-degree-down': [[4, -60, 2], Math.PI / 2, 0.5 * DEGREE, 14],
    'parallel-top': [[4, -2, 60], Math.PI / 2, Math.PI / 2, 22],
    'parallel-from-below': [...from([-9, -17, -9], [4, -3, 0]), 18],
}))
    fs.writeFileSync(path.join(process.argv[3], `${name}.png`), await site.picture(...view));
await site.close();
