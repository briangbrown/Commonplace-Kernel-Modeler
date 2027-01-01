// One scenario for each tool, in the order of the toolbar. All of them are in the core set.
import { boxOf, expect, FT, test } from './app.mjs';

test.describe('each tool', { tag: '@core' }, () => {
    test('Select: one, two and three clicks', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        const picked = async () => {
            const { faces, edges } = (await app.session()).selection;
            return [faces.length, edges.length];
        };
        await app.click([3, 0, 1.5]);
        expect(await picked(), 'a click selects the face').toEqual([1, 0]);
        await app.click([4, 0, 1], { count: 2 });
        const double = await picked();
        await app.click([3, 0, 1.5], { count: 3 });
        expect([double, await picked()], 'double-click: face and its edges; triple-click: the whole body').toEqual([
            [1, 4],
            [6, 12],
        ]);
    });

    test('Eraser: an edge takes the faces on it', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press('e');
        await app.click([3, 0, 3]);
        expect(await app.model(), 'erasing a top edge takes its two faces').toMatchObject({ faces: 4, edges: 11 });
        await app.press('Control+z');
        const m = await app.model();
        expect(m, 'undo puts them back').toMatchObject({ faces: 6 });
        expect(m.volume, 'undo puts them back').toBeCloseTo(72, 2);
    });

    test('Line: a closed chain makes a face', async ({ app }) => {
        await app.open();
        await app.view('top');
        await app.press('l');
        for (const p of [
            [0, 0, 0],
            [3, 0, 0],
            [3, 2, 0],
        ])
            await app.click(p);
        expect((await app.model()).faces, 'an open chain is only lines').toBe(0);
        await app.click([0, 0, 0]);
        expect(await app.model(), 'the last point on the first closes a triangle').toMatchObject({
            faces: 1,
            edges: 3,
        });
        await app.hover([1, -1, 0]);
        await app.type(`1'`);
        expect(await app.status(), 'the chain ended').toMatch(/not a value this tool can use/);
    });

    test('Arc: with its chord it bounds a face', async ({ app }) => {
        await app.open();
        await app.press('a');
        await app.click([0, 0, 0]);
        await app.hover([2, 0, 0]);
        await app.type(`4'`);
        await app.hover([2, 1, 0]);
        await app.type(`2'`);
        await app.press('l');
        await app.click([0, 0, 0]);
        await app.click([4, 0, 0]);
        expect(await app.model(), 'arc + chord make a half-disc face').toMatchObject({ faces: 1, edges: 2 });
        await app.view('fit');
        await app.press('p');
        await app.click([2, 1, 0]);
        await app.nudge(0, -60);
        await app.type(`3'`);
        const m = await app.model();
        expect(m.volume, `pushed 3': half a cylinder, 6π ft³, closed`).toBeCloseTo(6 * Math.PI, 2);
        expect(m, `pushed 3': half a cylinder, 6π ft³, closed`).toMatchObject({ solids: 1, open: 0 });
    });

    test('Rectangle: two sizes, typed', async ({ app }) => {
        await app.open();
        await app.press('r');
        await app.click([0, 0, 0]);
        await app.hover([2, 1, 0]);
        await app.type(`5',3'`);
        const m = await app.model();
        expect(m).toMatchObject({ faces: 1, edges: 4 });
        expect(m.box.map((c) => +c.toFixed(6))).toEqual([0, 0, 0, 5, 3, 0]);
    });

    test('Circle: a radius, typed', async ({ app }) => {
        await app.open();
        await app.press('c');
        await app.click([0, 0, 0]);
        await app.hover([1, 1, 0]);
        await app.type(`2'`);
        const m = await app.model();
        expect(m).toMatchObject({ faces: 1, edges: 1 });
        expect(m.box.map((c) => +c.toFixed(6))).toEqual([-2, -2, 0, 2, 2, 0]);
        await app.press('Space');
        await app.click([0.5, 0.5, 0]);
        expect(await app.info()).toMatch(/Area12\.57 ft²/);
    });

    test('Push/Pull: a drag, a typed distance and a double-click', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press('p');
        await app.drag([3, 2, 3], [3, 2, 5]);
        const dragged = (await app.model()).volume;
        await app.type(`1'`);
        const typed = (await app.model()).volume;
        const wording = `press-drag-release pulls the top; a typed distance then corrects it to 1'`;
        expect(dragged, wording).toBeGreaterThan(72.5);
        expect(typed, wording).toBeCloseTo(96, 2);
        await app.click([3, 2, 4], { count: 2 });
        expect((await app.model()).volume, 'double-click repeats the last distance').toBeCloseTo(120, 2);
    });

    test('Offset: a ring inside a face', async ({ app }) => {
        await app.open();
        await app.rectangle(6, 4);
        await app.press('f');
        await app.click([1, 2, 0]);
        await app.hover([2, 2, 0]);
        await app.type(`1'`);
        expect(await app.model(), 'one ring and the inner face').toMatchObject({ faces: 2, edges: 8 });
        expect(await app.info(), 'neither is selected').toMatch(/^Model\|/);
    });

    test('Offset: the new face has the color of the face around it, and nothing is selected', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press('f');
        await app.click([3, 2, 3]);
        await app.click([1, 2, 3]);
        expect((await app.model()).faces, 'the offset was made').toBe(7);
        await app.press('Space');
        expect(await app.info(), 'the panel tells of the model').toMatch(/^Model\|/);
        const patches = await app.colors(
            [
                [3, 2, 3],
                [0.5, 2, 3],
            ],
            { reach: 6, pick: (pixels) => pixels },
        );
        const [[around]] = patches.slice(1);
        for (const color of patches.flat()) expect(color, 'every pixel of both faces').toEqual(around);
    });

    test('Offset of a selected face: it is gone, and neither face in its place is selected', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.click([3, 2, 3]);
        expect((await app.session()).selection.faces).toHaveLength(1);
        await app.press('f');
        await app.click([3, 2, 3]);
        await app.click([1, 2, 3]);
        expect((await app.model()).faces, 'the offset was made').toBe(7);
        expect((await app.session()).selection).toEqual({ faces: [], edges: [], instances: [] });
    });

    test('Move: a face of a solid', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.click([3, 2, 3]);
        await app.press('m');
        await app.click([3, 2, 3]);
        await app.press('ArrowUp');
        await app.hover([3, 2, 4]);
        await app.type(`1'`);
        expect((await app.model()).volume, `moving the top face up 1' stretches the box`).toBeCloseTo(96, 2);
    });

    test('Rotate: a typed angle about a locked axis', async ({ app }) => {
        await app.open();
        await app.halfCylinder(2, 3);
        await app.press('Control+a', 'g', 'q', 'ArrowUp');
        await app.click([0, 0, 0]);
        await app.click([3, 0, 0]);
        await app.hover([2.5, 2, 0]);
        await app.type('90');
        const m = (await app.model()).groups[0].matrix.map((v) => Math.abs(+v.toFixed(6)));
        expect([m[0], m[1], m[4], m[5], m[12]], 'rotate 90° about blue through the origin').toEqual([0, 1, 1, 0, 0]);
    });

    test('Scale: a corner grip and a side grip', async ({ app, page }) => {
        await app.open();
        await app.halfCylinder(2, 3);
        await app.press('Control+a', 'g', 's');
        const grips = async () => {
            const at = await page.evaluate(() =>
                [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.grip'))]
                    .filter((g) => g.style.display !== 'none')
                    .map((g) => {
                        const r = g.getBoundingClientRect();
                        return [r.x + r.width / 2, r.y + r.height / 2];
                    }),
            );
            const b = (await app.model()).groups[0].box,
                middle = (k) => (b[k] + b[k + 3]) / 2;
            const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0, 1, 2].map((k) => b[(i >> k) & 1 ? k + 3 : k]));
            const sides = [0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2].map((k) => (k === i % 3 ? b[i] : middle(k))));
            const shown = async (points) => {
                let n = 0;
                for (const p of points) {
                    const s = await app.screenOf(p);
                    if (at.some(([x, y]) => Math.hypot(x - s.x, y - s.y) < 2)) n++;
                }
                return n;
            };
            return { all: at.length, corners: await shown(corners), sides: await shown(sides) };
        };
        expect(await grips(), 'scale shows corner and side grips').toEqual({ all: 14, corners: 8, sides: 6 });
        await app.click([4, 0, 3]);
        await app.hover([4.4, -0.2, 3.3]);
        await app.type('2');
        expect((await app.model()).groups[0].volume, 'corner grip, typed 2: eight times the volume').toBeCloseTo(
            48 * Math.PI,
            2,
        );
        await app.view('fit');
        const [x0, y0, z0, x1, y1, z1] = (await app.model()).groups[0].box;
        await app.drag([(x0 + x1) / 2, (y0 + y1) / 2, z1], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
        const g = (await app.model()).groups[0];
        expect(Math.abs(g.volume - 24 * Math.PI), 'side grip dragged to half height: one axis only').toBeLessThan(0.05);
        expect(
            [g.box[3] - g.box[0], g.box[4] - g.box[1], g.box[5] - g.box[2]].map((c) => c.toFixed(3)),
            'side grip dragged to half height: one axis only',
        ).toEqual([x1 - x0, y1 - y0, (z1 - z0) / 2].map((c) => c.toFixed(3)));
    });

    test('Follow Me: a profile along an open path', async ({ app }) => {
        await app.open();
        // an L-shaped path on the ground and a 6" square profile standing at its start
        await app.lines([
            [
                [0, 0, 0],
                [10, 0, 0],
                [10, 6, 0],
            ],
        ]);
        await app.view('fit');
        await app.press('l');
        await app.click([0, 0, 0]);
        await app.press('ArrowLeft');
        await app.nudge(-20, -5);
        await app.type(`3"`);
        await app.press('ArrowUp');
        await app.nudge(0, -30);
        await app.type(`6"`);
        await app.press('ArrowLeft');
        await app.nudge(40, 10);
        await app.type(`6"`);
        await app.press('ArrowUp');
        await app.nudge(0, 60);
        await app.type(`6"`);
        await app.press('ArrowDown');
        await app.click([0, 0, 0]);
        expect((await app.model()).faces, 'the profile is one face').toBe(1);
        await app.press('Space');
        await app.click([5, 0, 0]);
        await app.click([10, 3, 0], { hold: 'Shift' });
        await app.press('w');
        await app.click([0, 0, 0.25]);
        const g = (await app.model()).groups[0];
        expect(g, `open path: one closed solid of 0.25 ft² × 16' = 4.00 ft³`).toMatchObject({ solids: 1, open: 0 });
        expect(g.volume, `open path: one closed solid of 0.25 ft² × 16' = 4.00 ft³`).toBeCloseTo(4, 2);
        expect(
            g.box.map((v) => +v.toFixed(6)),
            'its start is where the profile was drawn',
        ).toEqual([0, -0.25, 0, 10.25, 6, 0.5]);
    });

    test('Paint: a color that follows its face', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press('b');
        await app.click([3, 0, 2]);
        await app.press('p');
        await app.click([3, 0, 2]);
        await app.hover([3, -2, 2]);
        await app.type(`1'`);
        const [{ q, colors }] = await app.parts();
        expect(
            [...colors.keys()].map((id) => q.kindOf(id)),
            'paint stays on a face through an edit',
        ).toContain('face');
        expect(
            [...colors.keys()].every((id) => q.kindOf(id) === 'face'),
            'paint stays on a face through an edit',
        ).toBe(true);
        const front = q.faceIds().find((f) => q.face(f).normal[1] < -0.9);
        expect(boxOf(q.face(front).outline.map((v) => q.position(v)))[1] / FT, 'the face moved out').toBeCloseTo(-1, 6);
        expect(colors.get(front), 'the face that moved is the painted one').toBe('#c96f4a');
    });

    test('Tape Measure: the distance between two points', async ({ app }) => {
        await app.open();
        await app.box(6, 4, 3);
        await app.press('t');
        await app.click([0, 0, 0]);
        await app.click([6, 4, 3]);
        expect(await app.status(), 'tape measure reports the distance').toMatch(/Distance 7' 9 3\/4"/);
    });

    test('Orbit: a drag turns the view about the point under it', async ({ app }) => {
        await app.open('?sample');
        const roof = [8, 2, 10.2],
            corner = [16, 12, 8],
            before = await app.at(roof),
            was = await app.screenOf(corner);
        await app.press('o');
        await app.drag(roof, { dx: 90, dy: 30 });
        const now = await app.screenOf(corner),
            pivot = await app.screenOf(roof);
        expect(Math.hypot(now.x - was.x, now.y - was.y), 'the rest of the model moves').toBeGreaterThan(50);
        expect(Math.hypot(pivot.x - before.x, pivot.y - before.y), 'the point under the cursor stays').toBeLessThan(1);
    });

    test('Pan: a drag slides the view with the pointer', async ({ app }) => {
        await app.open('?sample');
        const roof = [8, 2, 10.2],
            before = await app.at(roof);
        await app.press('h');
        await app.drag(roof, { dx: 80, dy: 20 });
        const now = await app.screenOf(roof);
        expect([now.x - before.x, now.y - before.y].map(Math.round), 'the point under the cursor goes with it').toEqual(
            [80, 20],
        );
    });
});
