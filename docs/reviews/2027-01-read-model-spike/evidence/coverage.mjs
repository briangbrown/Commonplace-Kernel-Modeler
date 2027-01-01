// Test "Coverage" of D003-5: which kernel functions run while the pointer moves, for every tool.
//   node coverage.mjs
// The application is served as it is, except that the browser gets app.js with a kernel that notes each call. Every tool is
// picked up in a page of its own and moved over the sample building, a cylinder, an arc and a group that is stretched, before and
// within its step, and once more inside a group. The names are compared with the list below, which comes from reading the code.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { serve } from '../../../../build/serve.mjs';

const ROOT = path.join(import.meta.dirname, '../../../..');
/** What `infer`, `pickWorld`, the `move` handlers and all that they call read, and what answers it instead. */
const EXPECTED = {
    'query.pickFace': 'faces: positions, surface, edges',
    'query.face': 'faces: surface.normal',
    'query.tangentPlane': 'faces: surface; normals for the side, and where the surface is sampled',
    'query.vertexIds': 'vertices',
    'query.position': 'vertices: position',
    'query.edgePointAt': 'edges: curve, and its middle where it is sampled',
    'query.edgeCurve': 'edges: curve.center',
    'query.classifyPointOnFace': 'faces: surface, edges',
    offset: 'core: preview',
    planTransform: 'core: preview',
    'tessellate.frame': 'core: preview',
};

/** The kernel of the page: it notes each function that runs, under the name of what is going on. */
const WATCHED = `const K = (() => {
    const seen = (window.seen = { now: null, calls: {} });
    const note = (name) => { if (seen.now) { const at = (seen.calls[seen.now] ??= {}); at[name] = (at[name] ?? 0) + 1; } };
    const noting = (of, prefix) => new Proxy(of, { get(target, name) {
        const value = target[name];
        return typeof value === 'function' ? (...args) => { note(prefix + name); return value.apply(target, args); } : value;
    } });
    return new Proxy(KERNEL, { get(target, name) {
        const value = target[name];
        if (typeof value !== 'function' || /^[A-Z]/.test(name)) return value;
        if (name === 'query') return (model) => noting(value(model), 'query.');
        if (name === 'tessellate') return (model) => noting(value(model), 'tessellate.');
        return (...args) => { note(name); return value(...args); };
    } });
})();`;
const IMPORT = /^import \{\s*K,/m;
const source = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
if (!IMPORT.test(source)) throw new Error('app.js no longer imports the kernel as this script expects.');
const watched = source.replace(IMPORT, 'import { K as KERNEL, ').replace(/^const BUILD = /m, `${WATCHED}\nconst BUILD = `);

const server = await serve(ROOT), address = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/?sample`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const calls = {};

/** One page with the model, and what a hand does in it. Points are meters. */
async function open() {
    const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
    page.on('pageerror', (e) => { throw e; });
    await page.route('**/app.js', (route) => route.fulfill({ body: watched, contentType: 'text/javascript' }));
    await page.goto(address);
    await page.waitForFunction(() => 'plumbline' in window);
    await page.evaluate(async () => {
        const { ready, ops, THREE, drawn, doc, defOf } = plumbline, V = THREE.Vector3;
        await ready;
        const r = await ops.circle(new V(7, 0, 0), 0.8, new V(0, 0, 1), null);
        await ops.push([...r.faces][0], 1.5);
        await ops.arc(new V(5, -4, 0), new V(6.5, -4, 0), new V(5.75, -3.6, 0));
        const floor = doc.insts.find((i) => defOf(i).name === 'Porch deck'); // stretched along one axis
        await ops.transform('Scale', { ids: [], insts: [floor] }, new THREE.Matrix4().makeScale(1, 1.2, 1));
        plumbline.zoomFit();
        await drawn();
    });
    const settle = () => page.evaluate(() => plumbline.drawn());
    const noting = async (name, work) => {
        await settle();
        await page.evaluate((n) => { window.seen.now = n; }, name);
        await work();
        await settle();
        await page.evaluate(() => { window.seen.now = null; });
    };
    const at = async (p) => { const s = await page.evaluate((q) => plumbline.screenOf(q), p); return [s.x, s.y]; };
    return {
        page, settle, at,
        tool: (id) => page.evaluate((t) => plumbline.setTool(t), id),
        /** Moves over corners, edges, the cylinder, the arc and a grid of places. */
        sweep: (name) => noting(`${name}, move`, async () => {
            for (const p of [[0, 0, 2.4384], [2.4, 0, 2.4384], [7.8, 0, 1.5], [7, 0, 1.5], [7, -0.79, 0.8], [1.2, 0, 2], [2.4, -1, 0.15], [7.3, 0.3, 1.5], [5.75, -3.6, 0]]) await page.mouse.move(...(await at(p)), { steps: 2 });
            for (let y = 200; y < 800; y += 75) for (let x = 130; x < 1040; x += 65) await page.mouse.move(x, y);
        }),
        click: (name, p) => noting(`${name}, press`, async () => { await page.mouse.move(...(await at(p))); await page.mouse.down(); await page.mouse.up(); }),
        press: (name, work) => noting(`${name}, press`, work),
        async close() {
            for (const [name, found] of Object.entries(await page.evaluate(() => window.seen.calls))) calls[name] = { ...calls[name], ...found };
            await page.close();
        },
    };
}
// places that a press can begin on: a wall, the top of the cylinder, the ground, a corner
const WALL = [1, 0, 2.2], TOP = [7, 0.3, 1.5], GROUND = [5.5, -3, 0], CORNER = [7.8, 0, 1.5];
const STEPS = {
    line: [GROUND], rect: [GROUND], circle: [GROUND], arc: [GROUND, [6.5, -3, 0]], push: [TOP], offset: [TOP], move: [TOP], rotate: [TOP, CORNER],
    follow: [], paint: [], tape: [GROUND], orbit: [], pan: [], select: [], eraser: [], scale: [],
};
for (const [tool, steps] of Object.entries(STEPS)) {
    const a = await open();
    await a.tool(tool);
    await a.sweep(tool);
    for (const [i, place] of steps.entries()) { await a.click(tool, place); await a.sweep(`${tool}, step ${i + 1}`); }
    await a.close();
}
/** With the button down: a box of Select, a stroke of the Eraser, the camera, and a grip of Scale. */
for (const tool of ['select', 'eraser', 'orbit', 'pan']) {
    const a = await open();
    await a.tool(tool);
    await a.press(tool, async () => { await a.page.mouse.move(...(await a.at(GROUND))); await a.page.mouse.down(); });
    await a.sweep(`${tool}, drag`);
    await a.close();
}
{
    const a = await open();
    await a.tool('select');
    await a.click('select', TOP);
    await a.tool('scale');
    await a.settle();
    const grip = await a.page.evaluate(() => { const { x, y } = plumbline.tools.scale.grips.map((g) => plumbline.screenOf(g.p.toArray())).find((s) => s.onCanvas || true); return [x, y]; });
    await a.press('scale', async () => { await a.page.mouse.move(...grip); await a.page.mouse.down(); await a.page.mouse.up(); });
    await a.sweep('scale, step 1');
    await a.close();
}
{   // a group: moved as a whole, and the tools inside it
    const a = await open();
    await a.page.evaluate(() => { const i = plumbline.doc.insts.find((x) => plumbline.defOf(x).name === 'Porch deck'); plumbline.selection.insts.add(i); });
    await a.tool('move');
    await a.click('move a group', GROUND);
    await a.sweep('move a group, step 1');
    await a.close();
}
for (const tool of ['line', 'rect', 'push', 'offset', 'select']) {
    const a = await open();
    await a.page.evaluate(() => { plumbline.state.editInst = plumbline.doc.insts.find((x) => plumbline.defOf(x).name === 'Porch deck'); plumbline.syncView(); });
    await a.tool(tool);
    await a.sweep(`${tool} in a group`);
    if (tool !== 'select') { await a.click(`${tool} in a group`, [1.6, -0.7, 0.1524]); await a.sweep(`${tool} in a group, step 1`); }
    await a.close();
}
{   // the wheel, and the first press of the camera, look for what is under the pointer
    const a = await open();
    await a.press('wheel', async () => { await a.page.mouse.move(...(await a.at(WALL))); await a.page.mouse.wheel(0, 200); });
    await a.close();
}
await browser.close();
server.close();

const moved = Object.entries(calls).filter(([name]) => name.endsWith(', move'));
const names = new Set(moved.flatMap(([, found]) => Object.keys(found)));
console.log('| Runs while the pointer moves | In | Answered by |\n| --- | --- | --- |');
for (const name of [...names].sort()) console.log(`| \`${name}\` | ${moved.filter(([, found]) => found[name]).map(([at]) => at.replace(', move', '')).join('; ')} | ${EXPECTED[name] ?? 'NOT IN THE LIST'} |`);
console.log(`\nIn the list and never seen: ${Object.keys(EXPECTED).filter((n) => !names.has(n)).join(', ') || 'none'}`);
console.log(`Seen and not in the list: ${[...names].filter((n) => !(n in EXPECTED)).join(', ') || 'none'}`);
const pressed = new Set(Object.entries(calls).filter(([name]) => name.endsWith(', press')).flatMap(([, found]) => Object.keys(found)));
console.log(`At the presses: ${[...pressed].sort().join(', ')}`);
