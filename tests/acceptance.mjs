// Acceptance checks, driven through the real interface in headless Chromium:
// mouse clicks at projected model points, tool shortcuts, and typed measurements.
//   node tests/acceptance.mjs [--only <group>,<group>] [--shots <dir>] [--root <folder of another copy of the app>]
// The run fails when its result cannot be trusted: an error on the page, a
// selection that matches no group, or a group that ran fewer or more checks
// than it states.
import { chromium } from '@playwright/test';
import * as K from '@commonplace-technologies/kernel';
import { readStep } from '@commonplace-technologies/kernel-step';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const flag = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const root = path.resolve(flag('--root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const shots = flag('--shots');
const only = flag('--only')?.split(',') ?? null;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
// The headers Cloudflare Pages will send (`_headers`), so the suite also proves
// the app runs under its content security policy.
const HEADERS = Object.fromEntries(fs.readFileSync(path.join(root, '_headers'), 'utf8').split('\n')
    .filter((l) => /^\s+\S+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));
const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()); });

const FT = 0.3048;
const ft = (x, y, z) => [x * FT, y * FT, z * FT];
const results = [];
let current = '';
function check(name, ok, detail = '') {
    results.push({ group: current, name, ok: !!ok, detail });
    console.log(`  ${ok ? 'pass' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}
const near = (a, b, tol = 0.005) => Math.abs(a - b) < tol;

/** The queue is empty and the view shows its result. */
const drawn = () => page.evaluate(() => plumbline.drawn());
/** Nothing is pending: also no autosave, and no point about to be remembered. */
const idle = () => page.evaluate(() => plumbline.idle());
const stats = (which) => page.evaluate((w) => {
    const p = w === undefined ? plumbline.doc.root : plumbline.defOf(plumbline.doc.insts[w]).part;
    return plumbline.stats(p);
}, which);
const status = () => page.evaluate(() => document.querySelector('#status').textContent);
const snapLabel = () => page.evaluate(() => { const e = document.querySelector('#snaplabel'); return e.style.display === 'none' ? '' : e.textContent; });
/** Where a model point is on the page. A point the pointer cannot reach there fails the check by name. */
async function at(p) {
    const r = await page.evaluate((q) => {
        const view = document.querySelector('#view'), s = plumbline.screenOf(q), b = view.getBoundingClientRect(), x = b.left + s.x, y = b.top + s.y;
        const top = document.elementFromPoint(x, y);
        return { x, y, reach: !s.behind && x > b.left && x < b.right && y > b.top && y < b.bottom && !!top && view.contains(top) };
    }, p);
    if (!r.reach) throw new Error(`the point ${p.map((c) => (c / FT).toFixed(2)).join(', ')} (feet) is not on the canvas: it falls at ${r.x.toFixed(0)}, ${r.y.toFixed(0)}`);
    return { x: r.x, y: r.y };
}
async function hover(p) { const s = await at(p); await page.mouse.move(s.x, s.y, { steps: 4 }); await drawn(); }
async function click(p, opts = {}) {
    await hover(p);
    const s = await at(p);
    for (let i = 0; i < (opts.count || 1); i++) { await page.mouse.down(); await page.mouse.up(); }
    await drawn();
    return s;
}
async function key(k) { await page.keyboard.press(k); }
async function type(text) { await page.keyboard.type(text); await page.keyboard.press('Enter'); await drawn(); }
async function tool(k) { await page.keyboard.press(k); }
async function fresh(view = 'iso') {
    await page.evaluate(() => plumbline.commands.new());
    await drawn();
    await page.keyboard.press('Space');
    await page.evaluate((v) => plumbline.setView(v), view);
}
async function shot(name) { if (shots) { await drawn(); await page.screenshot({ path: path.join(shots, name + '.png') }); } }
/** Rectangle on the ground from the origin, pushed up: the box most checks start from. */
async function boxFromOrigin(w, d, h, on = [w / 2, d / 2]) {
    await tool('r');
    await click([0, 0, 0]);
    await hover(ft(w / 3, d / 3, 0));
    await type(`${w}',${d}'`);
    await page.evaluate(() => plumbline.zoomFit());
    await tool('p');
    await click(ft(on[0], on[1], 0));
    const s = await at(ft(on[0], on[1], 0));
    await page.mouse.move(s.x, s.y - 70, { steps: 4 });
    await type(`${h}'`);
    await page.evaluate(() => plumbline.zoomFit());
}

/** What a toolbar button downloads, or null when nothing arrives. */
async function downloadOf(cmd) {
    const arrives = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
    await page.click(`[data-cmd="${cmd}"]`);
    const d = await arrives;
    return d && { name: d.suggestedFilename(), path: await d.path(), bytes: fs.readFileSync(await d.path()) };
}
/** Volume, bounds and corners of everything placed in the document, in feet, from the kernel. */
const documentSize = () => page.evaluate(() => {
    const { doc, defOf, THREE } = plumbline, F = 0.3048, box = new THREE.Box3(), corners = [];
    let volume = 0;
    for (const [part, matrix] of [[doc.root, new THREE.Matrix4()], ...doc.insts.map((i) => [defOf(i).part, i.matrix])]) {
        if (!part.q.counts().faceCount) continue;
        volume += part.q.massProperties().volume * Math.abs(matrix.determinant()) / F ** 3;
        for (const v of part.q.vertexIds()) { const p = new THREE.Vector3(...part.q.position(v)).applyMatrix4(matrix); box.expandByPoint(p); corners.push(p.toArray().map((c) => c / F)); }
    }
    return { volume, box: [...box.min.toArray(), ...box.max.toArray()].map((c) => c / F), corners };
});
const sameSize = (a, b) => near(a.volume, b.volume, 0.01) && a.box.every((c, i) => near(c, b.box[i], 0.001));
const sizeText = (s) => `${s.volume.toFixed(2)} ft³ in ${s.box.map((c) => c.toFixed(2)).join(', ')}`;
/** Every point of each list has a point of the other within a thousandth of a foot. */
function samePlaces(a, b) {
    const missing = (from, to) => from.filter((p) => !to.some((q) => p.every((c, i) => near(c, q[i], 0.001)))).length;
    return !missing(a, b) && !missing(b, a);
}
/** Volume, bounds and corners of a text STL in millimeters, in feet, from its triangles. */
function stlSize(text) {
    const n = [...text.matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => m.slice(1).map((c) => Number(c) / 304.8));
    const box = [0, 1, 2].map((k) => n.reduce((a, p) => Math.min(a, p[k]), Infinity)).concat([0, 1, 2].map((k) => n.reduce((a, p) => Math.max(a, p[k]), -Infinity)));
    let volume = 0;
    for (let i = 0; i + 2 < n.length; i += 3) {
        const [a, b, c] = [n[i], n[i + 1], n[i + 2]];
        volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    return { volume, box, corners: [...new Map(n.map((p) => [p.map((c) => c.toFixed(4)).join(), p])).values()] };
}
/** Colors the user sees at points of the page, as [red, green, blue]. */
async function colorsAt(points) {
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(async ({ png, points }) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }));
        const c = new OffscreenCanvas(image.width, image.height).getContext('2d');
        c.drawImage(image, 0, 0);
        return points.map(({ x, y }) => [...c.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)]);
    }, { png, points });
}

/** Open the application afresh. */
async function open(query = '') { await page.goto(base + query); await page.evaluate(() => plumbline.ready); }

let groups = 0;
/** One group of checks. `count` is how many it must run, so that a check that is lost or skipped shows. */
async function run(id, title, count, fn) {
    if (only && !only.includes(String(id))) return;
    groups++;
    current = `${id}. ${title}`;
    console.log(`\n${current}`);
    const start = results.length, errorsBefore = pageErrors.length;
    try { if (page.url() === 'about:blank') await open('?sample'); await fn(); } catch (e) { check('ran to the end', false, e.message.split('\n')[0]); }
    const errors = [...new Set(pageErrors.slice(errorsBefore))];
    check('no error on the page', !errors.length, errors.slice(0, 3).join(' | '));
    const ran = results.length - start;
    if (ran !== count) check('all of its checks ran', false, `${ran} ran, ${count} expected`);
    await shot(`check-${id}`);
}

await run(0, 'Start-up, sample building and units', 6, async () => {
    const s = await page.evaluate(() => {
        const names = plumbline.doc.insts.map((i) => plumbline.defOf(i).name);
        const posts = plumbline.doc.insts.filter((i) => plumbline.defOf(i).name === 'Post');
        return { root: plumbline.stats(), names, posts: posts.length, shared: new Set(posts.map((p) => p.defId)).size,
            defsOk: [...plumbline.doc.defs.values()].every((d) => plumbline.K.validate(d.part.model).problems.length === 0) };
    });
    check('sample walls are one closed solid with no problems', s.root.bodies.length === 1 && s.root.bodies[0].closed && s.root.problems === 0);
    check('porch has four posts sharing one definition', s.posts === 4 && s.shared === 1, `${s.posts} posts, ${s.shared} definition`);
    check('every group definition validates', s.defsOk, s.names.join(', '));
    const u = await page.evaluate(() => {
        const P = plumbline.parseLength, F = 0.3048, I = 0.0254;
        return [[P(`12'6"`, 'ftin'), 12 * F + 6 * I], [P(`5' 3 1/2"`, 'ftin'), 5 * F + 3.5 * I], [P('8', 'ftin'), 8 * I], [P('2.4m', 'ftin'), 2.4], [P('300mm', 'ftin'), 0.3],
            [P('8', 'm'), 8], [P('8', 'mm'), 0.008], [P('1/2"', 'ftin'), 0.5 * I], [P(`1'6"`, 'ftin'), 1.5 * F], [P('12/16', 'ftin'), 0.75 * I]];
    });
    check('lengths parse: 12\'6", 5\' 3 1/2", bare numbers, 2.4m, 300mm', u.every(([a, b]) => a !== null && Math.abs(a - b) < 1e-9), JSON.stringify(u.filter(([a, b]) => a === null || Math.abs(a - b) > 1e-9)));
    const f = await page.evaluate(() => [plumbline.formatLength(12 * 0.3048 + 6.5 * 0.0254, 'ftin'), plumbline.formatLength(2.4, 'm'), plumbline.formatLength(0.3, 'mm')]);
    check('lengths format in each unit', f[0] === `12' 6 1/2"` && f[1] === '2.400 m' && f[2] === '300 mm', f.join(' | '));
});

await run(1, 'Walls from an offset ring, then a window and a door', 12, async () => {
    await fresh();
    await tool('r');
    await click([0, 0, 0]);
    check('first corner snaps to the origin', (await snapLabel()) === 'Origin', await snapLabel());
    await hover(ft(6, 4, 0));
    await type(`20',14'`);
    await page.evaluate(() => plumbline.zoomFit());
    let s = await stats();
    check("rectangle 20' × 14' drawn", s.counts.faceCount === 1 && s.counts.edgeCount === 4);
    await tool('f');
    await click(ft(2, 7, 0));
    await hover(ft(3, 7, 0));
    await type('6"');
    s = await stats();
    check('offset 6" inward leaves one ring and the inner face', s.counts.faceCount === 2 && s.counts.edgeCount === 8, JSON.stringify(s.counts));
    await tool('p');
    await click(ft(0.25, 7, 0));
    const a = await at(ft(0.25, 7, 0));
    await page.mouse.move(a.x, a.y - 60, { steps: 4 });
    await type(`9'`);
    await page.evaluate(() => plumbline.zoomFit());
    s = await stats();
    check('ring pushed up 9\': 297.00 ft³', near(s.volumeFt3, 297), s.volumeFt3?.toFixed(4));
    check('walls are closed, no validate problems', s.bodies.length === 1 && s.bodies[0].closed && s.problems === 0, JSON.stringify(s.bodies));
    check('the floor went to its own group and the user is told', s.groups === 1 && /own group/.test(await status()), await status());
    await shot('check-1a-walls');

    await tool('r');
    await click(ft(4, 0, 3));
    check('window corner lands on the wall face', (await snapLabel()) === 'On Face', await snapLabel());
    await hover(ft(6, 0, 5));
    await type(`4',4'`);
    await tool('p');
    await click(ft(6, 0, 5));
    await hover(ft(6, 2, 5));
    await type('6"');
    s = await stats();
    check('4\' × 4\' window cut through: 289.00 ft³', near(s.volumeFt3, 289), s.volumeFt3?.toFixed(4));
    check('still closed, no problems', s.bodies.every((b) => b.closed) && s.problems === 0);

    await tool('r');
    await click(ft(12, 0, 0));
    await hover(ft(13, 0, 3));
    await type(`3',7'`);
    await tool('p');
    await click(ft(13.5, 0, 3));
    await hover(ft(13.5, 2, 3));
    await type('6"');
    s = await stats();
    check('3\' × 7\' door cut from the ground: 278.50 ft³', near(s.volumeFt3, 278.5), s.volumeFt3?.toFixed(4));
    check('still closed, no problems', s.bodies.length === 1 && s.bodies[0].closed && s.problems === 0, JSON.stringify(s.bodies));
});

await run(2, 'Box, ridge moved up, circle pushed through', 8, async () => {
    await fresh();
    await boxFromOrigin(20, 14, 8);
    let s = await stats();
    check('box 20\' × 14\' × 8\': 2240.00 ft³', near(s.volumeFt3, 2240), s.volumeFt3?.toFixed(4));
    await tool('l');
    await click(ft(0, 7, 8));
    check('ridge starts on a midpoint', (await snapLabel()) === 'Midpoint', await snapLabel());
    await click(ft(20, 7, 8));
    s = await stats();
    check('ridge line splits the top; the chain ended', s.counts.faceCount === 7 && await page.evaluate(() => !plumbline.tools.line.from), JSON.stringify(s.counts));
    await tool('m');
    await click(ft(10, 7, 8));
    await key('ArrowUp');
    const a = await at(ft(10, 7, 8));
    await page.mouse.move(a.x, a.y - 80, { steps: 4 });
    await type(`5'`);
    await page.evaluate(() => plumbline.zoomFit());
    s = await stats();
    check('ridge moved up 5\': 2940.00 ft³', near(s.volumeFt3, 2940), s.volumeFt3?.toFixed(4));
    check('closed, no problems', s.bodies.length === 1 && s.bodies[0].closed && s.problems === 0);
    await tool('c');
    await click(ft(10, 0, 4));
    await hover(ft(11, 0, 4));
    await type(`1'6"`);
    await tool('p');
    await click(ft(10, 0, 4));
    await hover(ft(10, 3, 4));
    await type(`14'`);
    s = await stats();
    check('circle r 1\'-6" pushed through 14\': 2841.04 ft³', near(s.volumeFt3, 2841.04), s.volumeFt3?.toFixed(4));
    check('closed, no problems', s.bodies.length === 1 && s.bodies[0].closed && s.problems === 0, JSON.stringify(s.bodies));
});

await run(3, 'Follow Me all the way around a roof edge', 9, async () => {
    await fresh();
    await tool('r');
    await click([0, 0, 0]);
    await hover(ft(4, 3, 0));
    await type(`12',8'`);
    await page.evaluate(() => plumbline.zoomFit());
    // the 1' × 1' profile, drawn with the Line tool against the outside of the front edge
    await tool('l');
    await click(ft(6, 0, 0));
    check('profile starts at the edge midpoint', (await snapLabel()) === 'Midpoint', await snapLabel());
    await key('ArrowUp'); await hover(ft(6, 0, 1.5)); await type(`1'`);
    await key('ArrowLeft'); await hover(ft(6, -1.5, 1)); await type(`1'`);
    await key('ArrowUp'); await hover(ft(6, -1, 0.2)); await type(`1'`);
    await key('ArrowDown');
    await click(ft(6, 0, 0));
    let s = await stats();
    check('profile face formed against the edge', s.counts.faceCount === 2, JSON.stringify(s.counts));
    await tool('Space');
    await click(ft(3, 4, 0));
    await tool('w');
    await click(ft(6, -0.5, 0.5));
    const g = await page.evaluate(() => {
        const F = 0.3048, inst = plumbline.doc.insts[0];
        if (!inst) return null;
        const part = plumbline.defOf(inst).part, q = part.q, st = plumbline.stats(part);
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const v of q.vertexIds()) q.position(v).forEach((c, i) => { mn[i] = Math.min(mn[i], c / F); mx[i] = Math.max(mx[i], c / F); });
        const inside = [[6, 4, 0.5], [1, 1, 0.5], [11, 7, 0.5], [0.2, 4, 0.5], [6, 0.2, 0.5]].map((p) => q.classifyPointInBody(p.map((c) => c * F)));
        const ring = [[6, -0.5, 0.5], [12.5, 4, 0.5], [-0.5, 4, 0.5], [6, 8.5, 0.5], [12.5, 8.5, 0.5]].map((p) => q.classifyPointInBody(p.map((c) => c * F)));
        return { st, mn, mx, inside, ring, root: plumbline.stats(plumbline.doc.root) };
    });
    check('Follow Me made a group', !!g, await status());
    if (g) {
        check('44.00 ft³', near(g.st.volumeFt3, 44), g.st.volumeFt3?.toFixed(4));
        check('one closed solid, no problems', g.st.bodies.length === 1 && g.st.bodies[0].closed && g.st.problems === 0, JSON.stringify(g.st.bodies));
        const box = [...g.mn, ...g.mx].map((v) => +v.toFixed(6));
        check('it sits where the profile was drawn: x −1…13, y −1…9, z 0…1', JSON.stringify(box) === JSON.stringify([-1, -1, 0, 13, 9, 1]), JSON.stringify(box));
        check('entirely outside the roof', g.inside.every((c) => c === 'out') && g.ring.every((c) => c === 'in'), `${g.inside} | ${g.ring}`);
        check('the roof face is still there', g.root.counts.faceCount === 1, JSON.stringify(g.root.counts));
    }
});

await run(4, 'Subtract one group from another', 7, async () => {
    await fresh();
    await boxFromOrigin(4, 4, 8);
    await tool('Space');
    await click(ft(2, 0, 4), { count: 3 });
    await key('g');
    await drawn();
    let n = await page.evaluate(() => plumbline.doc.insts.length);
    check('first box grouped', n === 1 && (await stats()).counts.faceCount === 0);
    // move it to x 6…10, y 2…6 by typed distances along locked axes
    await tool('m');
    await click([0, 0, 0]); await key('ArrowRight'); await hover(ft(3, 0, 0)); await type(`6'`);
    await page.evaluate(() => plumbline.zoomFit());
    await click(ft(6, 0, 0)); await key('ArrowLeft'); await hover(ft(6, 3, 0)); await type(`2'`);
    await page.evaluate(() => plumbline.zoomFit());
    {   // wheel out so the origin is in view
        const c = await at(ft(4, 4, 0)), camera = await page.evaluate(() => JSON.stringify(plumbline.camera()));
        await page.mouse.move(c.x, c.y); await page.mouse.wheel(0, 500);
        await page.waitForFunction((was) => JSON.stringify(plumbline.camera()) !== was, camera); await drawn();
    }
    const o = await page.evaluate(() => plumbline.screenOf([0, 0, 0]));
    check('the wheel zooms out to bring the origin into view', o.x > 20 && o.y > 20 && !o.behind, JSON.stringify(o));
    await boxFromOrigin(8, 8, 5, [2, 1]);     // click where the first group does not hide the ground face
    await tool('Space');
    await click(ft(4, 0, 2.5), { count: 3 });
    await key('g');
    await drawn();
    const vols = await page.evaluate(() => plumbline.doc.insts.map((i) => plumbline.stats(plumbline.defOf(i).part).volumeFt3));
    check('two groups: 4×4×8 and 8×8×5', vols.length === 2 && near(vols[0], 128) && near(vols[1], 320), vols.map((v) => v.toFixed(2)).join(', '));
    await page.evaluate(() => plumbline.zoomFit());
    await click(ft(2, 0, 2.5));                    // the 8×8×5 group first: it keeps the result
    await page.keyboard.down('Shift');
    await click(ft(9, 2, 7));                      // then the 4×4×8 group
    await page.keyboard.up('Shift');
    const picked = await page.evaluate(() => [...plumbline.selection.insts].map((i) => plumbline.stats(plumbline.defOf(i).part).volumeFt3.toFixed(0)));
    check('both selected, large one first', picked.join() === '320,128', picked.join());
    await page.click('[data-cmd="g-subtract"]');
    await drawn();
    const r = await page.evaluate(() => ({ n: plumbline.doc.insts.length, s: plumbline.stats(plumbline.defOf(plumbline.doc.insts[0]).part) }));
    check('subtract leaves one group of 280.00 ft³', r.n === 1 && near(r.s.volumeFt3, 280), `${r.n} group, ${r.s.volumeFt3?.toFixed(4)}`);
    check('closed, no problems', r.s.bodies.every((b) => b.closed) && r.s.problems === 0);
});

await run(5, 'Rectangle touching a box at one corner', 8, async () => {
    await fresh();
    await boxFromOrigin(4, 4, 4);
    const before = await stats();
    await tool('r');
    await click(ft(4, 4, 0));
    check('starts on the box corner', (await snapLabel()) === 'Endpoint', await snapLabel());
    await hover(ft(6, 6, 0));
    await type(`4',4'`);
    const after = await stats();
    const g = await page.evaluate(() => {
        const inst = plumbline.doc.insts[0];
        if (!inst) return null;
        const q = plumbline.defOf(inst).part.q, f = q.faceIds();
        return { faces: f.length, area: f.length ? q.face(f[0]).area / 0.3048 ** 2 : 0, problems: plumbline.K.validate(plumbline.defOf(inst).part.model).problems.length };
    });
    check('the face is in its own group', !!g && g.faces === 1 && near(g.area, 16) && g.problems === 0, JSON.stringify(g));
    check('the box is untouched and no stray outline is left', JSON.stringify(before.counts) === JSON.stringify(after.counts) && near(after.volumeFt3, 64), JSON.stringify(after.counts));
    check('the user is told', /corner/.test(await status()), await status());
    // usable: enter the group and pull the face up 2'
    await tool('Space');
    await click(ft(6, 6, 0), { count: 2 });
    check('double-click enters the group', await page.evaluate(() => !!plumbline.state.editInst));
    await tool('p');
    await click(ft(6, 6, 0));
    const a = await at(ft(6, 6, 0));
    await page.mouse.move(a.x, a.y - 60, { steps: 4 });
    await type(`2'`);
    const v = await stats(0);
    check('the face pushes into a closed 32.00 ft³ solid', near(v.volumeFt3, 32) && v.bodies[0].closed && v.problems === 0, v.volumeFt3?.toFixed(4));
    await key('Escape'); await key('Escape'); await key('Escape');
    check('Escape leaves the group', await page.evaluate(() => !plumbline.state.editInst));
});

await run(6, 'Copy a group, 4x, then undo and redo every step', 8, async () => {
    await fresh();
    const sig = () => page.evaluate(() => JSON.stringify({ root: plumbline.doc.root.q.counts(), groups: plumbline.doc.insts.map((i) => [i.defId, i.matrix.elements.map((v) => +v.toFixed(6))]),
        sel: undefined, defs: plumbline.doc.insts.map((i) => plumbline.defOf(i).part.q.counts().faceCount) }));
    const trail = [await sig()];
    const step = async (fn) => { const n = await page.evaluate(() => plumbline.history.undo.length); await fn(); await drawn(); const m = await page.evaluate(() => plumbline.history.undo.length); for (let i = n; i < m; i++) trail.push(null); trail[trail.length - 1] = await sig(); };
    // build step by step so that each undo step has a recorded state
    await tool('r'); await click([0, 0, 0]); await hover(ft(1, 1, 0));
    await step(() => type(`3',3'`));
    await page.evaluate(() => plumbline.zoomFit());
    await tool('p'); await click(ft(1.5, 1.5, 0)); { const a = await at(ft(1.5, 1.5, 0)); await page.mouse.move(a.x, a.y - 60, { steps: 4 }); }
    await step(() => type(`3'`));
    await page.evaluate(() => plumbline.zoomFit());
    await tool('Space'); await click(ft(1.5, 0, 1.5), { count: 3 });
    await step(async () => { await key('g'); });
    await tool('m');
    await page.keyboard.down('Control');
    await click([0, 0, 0]);
    await page.keyboard.up('Control');
    await key('ArrowRight');
    await hover(ft(2, 0, 0));
    await step(() => type(`5'`));
    let n = await page.evaluate(() => plumbline.doc.insts.length);
    check('Ctrl + Move copies the group', n === 2, `${n} groups`);
    await step(() => type('4x'));
    const five = await page.evaluate(() => ({ n: plumbline.doc.insts.length, defs: new Set(plumbline.doc.insts.map((i) => i.defId)).size, xs: plumbline.doc.insts.map((i) => +(i.matrix.elements[12] / 0.3048).toFixed(4)) }));
    check('4x: five in total, one shared definition, 5\' apart', five.n === 5 && five.defs === 1 && JSON.stringify(five.xs) === '[0,5,10,15,20]', JSON.stringify(five));
    await page.evaluate(() => plumbline.zoomFit());
    await shot('check-6a-array');
    const full = trail.filter((t) => t !== null);
    check('five undo steps recorded (rectangle, push, group, copy, 4x)', trail.length === 6 && full.length === 6, `${trail.length - 1} steps`);
    let ok = true, where = '';
    for (let i = trail.length - 2; i >= 0; i--) {
        await key('Control+z'); await drawn();
        if ((await sig()) !== trail[i]) { ok = false; where = `undo to step ${i}`; break; }
    }
    check('undo returns every step in order', ok, where);
    check('nothing left to undo: empty model', (await stats()).counts.faceCount === 0 && (await stats()).groups === 0);
    ok = true; where = '';
    for (let i = 1; i < trail.length; i++) {
        await key('Control+y'); await drawn();
        if ((await sig()) !== trail[i]) { ok = false; where = `redo to step ${i}`; break; }
    }
    check('redo restores them', ok, where);
    await type('/5');   // not valid after undo/redo reset the tool; must not change anything
    check('five groups again', (await stats()).groups === 5);
});

await run(7, 'Reload: the model comes back unchanged', 4, async () => {
    await open('?sample');
    // change the sample so the restored model is not just the default: move a post and paint a wall
    await page.evaluate(async () => {
        const { ops, doc, THREE } = plumbline;
        await ops.transform('Move', { insts: [doc.insts.find((i) => plumbline.defOf(i).name === 'Post')] }, new THREE.Matrix4().makeTranslation(0.5, 0, 0));
        await ops.paint([doc.root.q.faceIds()[0]], '#4f7a8a');
    });
    await drawn();
    const snap = () => page.evaluate(() => {
        const strip = (v) => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object'
            ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'version' && k !== 'since').map(([k, x]) => [k, strip(x)])) : v;
        const d = strip(plumbline.serialize());
        return { text: JSON.stringify(d), root: plumbline.stats(), vols: plumbline.doc.insts.map((i) => plumbline.stats(plumbline.defOf(i).part).volumeFt3), colors: plumbline.doc.root.colors.size };
    });
    const before = await snap();
    await idle();     // the autosave is written
    await open();
    const after = await snap();
    check('restored from localStorage', /Restored/.test(await status()), await status());
    check('same faces, groups, placements and colors', before.text === after.text, `${before.text.length} vs ${after.text.length} chars`);
    check('same volumes, no problems', JSON.stringify(before.vols) === JSON.stringify(after.vols) && near(before.root.volumeFt3, after.root.volumeFt3, 1e-9) && after.root.problems === 0);
    await shot('check-7-restored');
});

await run(8, 'Extras: inference, selection, exports, New is undoable', 17, async () => {
    await open('?sample');
    // the files as the buttons deliver them, read back
    const size = await documentSize(), step = await downloadOf('step'), stl = await downloadOf('stl'), pdf = await downloadOf('pdf');
    await K.loadKernel();
    const back = step && await readStep(step.bytes);
    const solids = back?.ok ? back.bodies.flatMap(({ model }) => { const q = K.query(model); return q.bodies().map((b) => ({ closed: b.closed, points: b.vertexIds.map((v) => q.position(v).map((c) => c / FT)), volume: q.massProperties().volume })); }) : [];
    const stepBox = [0, 1, 2].map((k) => Math.min(...solids.flatMap((s) => s.points.map((p) => p[k])))).concat([0, 1, 2].map((k) => Math.max(...solids.flatMap((s) => s.points.map((p) => p[k])))));
    const stepSize = { volume: back?.ok ? back.bodies.reduce((a, { model }) => a + K.query(model).massProperties().volume / FT ** 3, 0) : 0, box: stepBox };
    check('STEP reads back as nine closed solids, with the volume and bounds of the model', step?.name === 'model.step' && solids.length === 9 && solids.every((s) => s.closed) && sameSize(stepSize, size), step ? `${solids.length} solids, ${sizeText(stepSize)}` : 'no file arrived');
    const mesh = stl && stlSize(stl.bytes.toString('latin1'));
    check('STL reads back with the volume and corners of the model, every group in its place', stl?.name === 'model.stl' && stl.bytes.toString('latin1', 0, 15) === 'solid plumbline' && sameSize(mesh, size) && samePlaces(mesh.corners, size.corners), stl ? `${sizeText(mesh)}, ${mesh.corners.length} corners` : 'no file arrived');
    check('the flat pattern arrives as a whole PDF', pdf?.name === 'flat-pattern.pdf' && pdf.bytes.toString('latin1', 0, 8) === '%PDF-1.4' && /%%EOF\s*$/.test(pdf.bytes.toString('latin1')) && pdf.bytes.length > 1000, pdf ? `${pdf.bytes.length} bytes` : 'no file arrived');
    const groups = (await stats()).groups;
    await page.click('[data-cmd="new"]'); await drawn();
    check('New empties the model', (await stats()).groups === 0 && (await stats()).counts.faceCount === 0);
    await key('Control+z'); await drawn();
    check('undo brings the model back', (await stats()).groups === groups && (await stats()).counts.faceCount > 0);

    await fresh();
    await boxFromOrigin(6, 4, 3);
    await tool('l');
    await hover(ft(6, 0, 3)); const l1 = await snapLabel();
    await hover(ft(3, 0, 3)); const l2 = await snapLabel();
    await hover(ft(1.3, 0, 3)); const l3 = await snapLabel();
    await hover(ft(2, 1.5, 3)); const l4 = await snapLabel();
    await hover(ft(0, 4, 0)); const l5 = await snapLabel();     // a corner hidden behind the box
    check('inference labels: Endpoint, Midpoint, On Edge, On Face', l1 === 'Endpoint' && l2 === 'Midpoint' && l3 === 'On Edge' && l4 === 'On Face', [l1, l2, l3, l4].join(' / '));
    check('a corner hidden behind a face is skipped', l5 !== 'Endpoint', l5 || '(none)');
    await click(ft(0, 0, 3));
    await hover(ft(0, 0, 3));
    await hover(ft(0, 0, 5.5));
    const l6 = await snapLabel();
    check('rubber line snaps to the blue axis', l6 === 'On Blue Axis', l6);
    await key('Escape');
    // rest on a corner to remember it, then a vertical line from elsewhere finds its level
    await hover(ft(6, 0, 3)); await idle();
    await click(ft(3, -1, 0));
    await hover(ft(3, -1, 3.02));
    const l7 = await snapLabel();
    const z = await page.evaluate(() => plumbline.infer.last.p.z / 0.3048);
    check('resting on a point remembers it: "Level with Point" on the blue axis', l7 === 'Level with Point' && Math.abs(z - 3) < 1e-9, `${l7} z=${z}`);
    await hover(ft(3, -1, 2)); await page.keyboard.down('Shift');
    await hover(ft(4, -1.5, 2.4));
    const l8 = await snapLabel();
    await page.keyboard.up('Shift');
    check('holding Shift keeps the axis the line is on', /On Blue Axis \(locked\)/.test(l8), l8);
    await key('Escape');
    const rt = await page.evaluate(async () => {
        const strip = (v) => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'version' && k !== 'since').map(([k, x]) => [k, strip(x)])) : v;
        const text = JSON.stringify(plumbline.serialize()), before = JSON.stringify(strip(JSON.parse(text)));
        await plumbline.commands.new(); await plumbline.drawn();
        const empty = plumbline.stats().counts.faceCount;
        await plumbline.openText(text); await plumbline.drawn();
        const same = JSON.stringify(strip(plumbline.serialize())) === before;
        await plumbline.openText('{"not":"ours"}');
        return { empty, same, bad: document.querySelector('#status').textContent, still: plumbline.stats().counts.faceCount };
    });
    check('save, New, open: the same model; a foreign file is refused with a message', rt.empty === 0 && rt.same && /not a Plumbline file/.test(rt.bad) && rt.still === 6, JSON.stringify(rt));
    await tool('Space');
    await click(ft(3, 0, 1.5), { count: 2 });
    const dbl = await page.evaluate(() => [plumbline.selection.faces.size, plumbline.selection.edges.size]);
    await click(ft(3, 0, 1.5), { count: 3 });
    const tri = await page.evaluate(() => [plumbline.selection.faces.size, plumbline.selection.edges.size]);
    check('double-click: face and its edges; triple-click: the whole body', dbl.join() === '1,4' && tri.join() === '6,12', `${dbl} / ${tri}`);
    // a window selection around everything, dragged to the right
    await key('Escape');
    const a = await at(ft(-1, -1, 0)), b = await at(ft(7, 5, 3));
    await page.evaluate(() => { plumbline.setView('top'); });
    const vb = await page.evaluate(() => { const r = document.querySelector('#view').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    const x0 = vb.l + 12, y0 = vb.t + 12, x1 = vb.r - 12, y1 = vb.b - 12;
    await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 6 }); await page.mouse.up();
    const win = await page.evaluate(() => [plumbline.selection.faces.size, plumbline.selection.edges.size]);
    await key('Escape');
    await page.mouse.move(x1, (y0 + y1) / 2); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2 + 3, { steps: 6 }); await page.mouse.up();
    const cross = await page.evaluate(() => [plumbline.selection.faces.size, plumbline.selection.edges.size]);
    await page.evaluate(() => { plumbline.setView('iso'); });
    check('drag right selects what is inside; drag left what is crossed', win.join() === '6,12' && cross[0] > 0 && cross[0] < 6 + 1 && cross[1] > 0 && cross[1] < 12, `${win} / ${cross}`);
    // press-drag-release push/pull, and a double-click that repeats it
    await key('Escape');
    await tool('p');
    const t0 = await at(ft(3, 2, 3)), t1 = await at(ft(3, 2, 5));
    await page.mouse.move(t0.x, t0.y); await page.mouse.down(); await page.mouse.move(t1.x, t1.y, { steps: 8 }); await page.mouse.up(); await drawn();
    const v1 = (await stats()).volumeFt3;
    await type(`1'`);
    const v2 = (await stats()).volumeFt3;
    check('press-drag-release pulls the top; a typed distance then corrects it to 1\'', v1 > 72.5 && near(v2, 96), `${v1.toFixed(2)} → ${v2.toFixed(2)}`);
    await click(ft(3, 2, 4), { count: 2 });
    const v3 = (await stats()).volumeFt3;
    check('double-click repeats the last distance', near(v3, 120), v3.toFixed(2));
    await tool('b');
    await click(ft(3, 0, 2));
    await tool('p');
    await click(ft(3, 0, 2)); await hover(ft(3, -2, 2)); await type(`1'`);
    const painted = await page.evaluate(() => { const r = plumbline.doc.root; return { n: r.colors.size, live: [...r.colors.keys()].every((id) => r.q.kindOf(id) === 'face') }; });
    check('paint stays on a face through an edit', painted.n >= 1 && painted.live, JSON.stringify(painted));
});

await run(9, 'Other tools: arc, rotate, scale, eraser, tape, group commands', 20, async () => {
    await fresh();
    // an arc closed by a line makes a face; pushed up it is a solid segment
    await tool('a');
    await click([0, 0, 0]); await hover(ft(2, 0, 0)); await type(`4'`);
    await hover(ft(2, 1, 0)); await type(`2'`);
    await tool('l');
    await click([0, 0, 0]); await click(ft(4, 0, 0));
    let s = await stats();
    check('arc + chord make a half-disc face', s.counts.faceCount === 1 && s.counts.edgeCount === 2, JSON.stringify(s.counts));
    await page.evaluate(() => plumbline.zoomFit());
    await tool('p');
    await click(ft(2, 1, 0)); { const a = await at(ft(2, 1, 0)); await page.mouse.move(a.x, a.y - 60, { steps: 4 }); } await type(`3'`);
    s = await stats();
    check('pushed 3\': half a cylinder, 6π ft³, closed', near(s.volumeFt3, 6 * Math.PI) && s.bodies[0].closed && s.problems === 0, s.volumeFt3?.toFixed(4));
    await page.evaluate(() => plumbline.zoomFit());
    await tool('Space');
    await click(ft(2, 0, 1.5));
    const info = await page.evaluate(() => document.querySelector('#info').textContent);
    check('info panel: area and unroll for a face', /Area12\.00 ft²/.test(info) && /Unrolls flatyes/.test(info), info);
    await page.evaluate(() => plumbline.setView('back'));
    await click(ft(2, 2, 1.5));
    await page.evaluate(() => plumbline.setView('iso'));
    const info2 = await page.evaluate(() => document.querySelector('#info').textContent + '|' + document.querySelector('#info-title').textContent);
    check('a curved wall is reported as unrolling flat', /Unrolls flatyes/.test(info2) && !/Surfaceflat/.test(info2), info2);
    await click(ft(2, 2, 3));     // the arc edge at the top
    const info3 = await page.evaluate(() => document.querySelector('#info').textContent + '|' + document.querySelector('#info-title').textContent);
    check('info panel: radius and length for an arc', /Radius2'/.test(info3) && /Arc$/.test(info3), info3);

    // group it, rotate 90° about the origin, scale it by a corner grip and a typed factor
    await click(ft(2, 0, 1.5), { count: 3 }); await key('g'); await drawn();
    await tool('q'); await key('ArrowUp');
    await click([0, 0, 0]); await click(ft(3, 0, 0)); await hover(ft(2.5, 2, 0)); await type('90');
    let m = await page.evaluate(() => plumbline.doc.insts[0].matrix.elements.map((v) => +v.toFixed(6)));
    check('rotate 90° about blue through the origin', m[0] === 0 && Math.abs(m[1]) === 1 && Math.abs(m[4]) === 1 && m[5] === 0 && m[12] === 0, JSON.stringify(m.slice(0, 6)));
    await key('Control+z'); await drawn();
    await tool('s');
    const grips = await page.evaluate(() => plumbline.tools.scale.grips.map((g) => ({ p: [g.p.x, g.p.y, g.p.z], uniform: g.uniform })));
    check('scale shows corner and side grips', grips.filter((g) => g.uniform).length === 8 && grips.filter((g) => !g.uniform).length === 6, `${grips.length} grips`);
    const corner = grips.find((g) => g.uniform && near(g.p[0], 4 * FT) && near(g.p[1], 0) && near(g.p[2], 3 * FT));
    await click(corner.p); await hover(ft(4.4, -0.2, 3.3)); await type('2');
    let v = await page.evaluate(() => { const i = plumbline.doc.insts[0]; return plumbline.stats(plumbline.defOf(i).part).volumeFt3 * Math.abs(i.matrix.determinant()); });
    check('corner grip, typed 2: eight times the volume', near(v, 48 * Math.PI, 0.01), v.toFixed(3));
    await page.evaluate(() => plumbline.zoomFit());
    const g2 = await page.evaluate(() => plumbline.tools.scale.grips.filter((g) => !g.uniform && g.axis === 2).sort((a, b) => b.p.z - a.p.z).map((g) => [g.p.x, g.p.y, g.p.z])[0]);
    { const a = await at(g2), b = await at([g2[0], g2[1], g2[2] / 2]); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up(); await drawn(); }
    v = await page.evaluate(() => { const i = plumbline.doc.insts[0]; return plumbline.stats(plumbline.defOf(i).part).volumeFt3 * Math.abs(i.matrix.determinant()); });
    check('side grip dragged to half height: one axis only', near(v, 24 * Math.PI, 0.05), v.toFixed(3));

    // tape measure and eraser on a plain box
    await fresh();
    await boxFromOrigin(6, 4, 3);
    await tool('t');
    await click([0, 0, 0]); await click(ft(6, 4, 3));
    check('tape measure reports the distance', /Distance 7' 9 3\/4"/.test(await status()), await status());
    await tool('e');
    await click(ft(3, 0, 3));
    s = await stats();
    check('erasing a top edge takes its two faces', s.counts.faceCount === 4 && s.counts.edgeCount === 11, JSON.stringify(s.counts));
    await key('Control+z'); await drawn();
    s = await stats();
    check('undo puts them back', s.counts.faceCount === 6 && near(s.volumeFt3, 72));

    // move a face of the solid, then copy loose geometry: the copy becomes a group
    await tool('Space'); await click(ft(3, 2, 3));
    await tool('m'); await click(ft(3, 2, 3)); await key('ArrowUp'); await hover(ft(3, 2, 4)); await type(`1'`);
    s = await stats();
    check('moving the top face up 1\' stretches the box', near(s.volumeFt3, 96) && s.problems === 0, s.volumeFt3?.toFixed(3));
    await tool('Space'); await click(ft(3, 0, 2), { count: 3 });
    await tool('m'); await page.keyboard.down('Alt'); await click([0, 0, 0]); await page.keyboard.up('Alt');
    await key('ArrowRight'); await hover(ft(3, 0, 0)); await type(`10'`);
    const cp = await page.evaluate(() => ({ n: plumbline.doc.insts.length, v: plumbline.doc.insts.map((i) => plumbline.stats(plumbline.defOf(i).part).volumeFt3), x: plumbline.doc.insts.map((i) => i.matrix.elements[12] / 0.3048), root: plumbline.stats().volumeFt3 }));
    check('Option + Move copies loose geometry into a group; the original stays', cp.n === 1 && near(cp.v[0], 96) && near(cp.x[0], 10) && near(cp.root, 96), JSON.stringify(cp));
    await type('/2');
    const dv = await page.evaluate(() => plumbline.doc.insts.map((i) => +(i.matrix.elements[12] / 0.3048).toFixed(4)));
    check('/2 divides the copy distance', JSON.stringify(dv) === '[5,10]', JSON.stringify(dv));

    // shared definitions: editing one copy edits all; make unique separates; explode, union, intersect
    await open('?sample');
    const r = await page.evaluate(async () => {
        const { doc, ops, defOf, state, stats, K } = plumbline;
        const posts = doc.insts.filter((i) => defOf(i).name === 'Post');
        const out = {};
        state.editInst = posts[0]; plumbline.syncView();
        const part = defOf(posts[0]).part, q = part.q;
        const top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
        await ops.push(top, 0.3048);
        state.editInst = null; plumbline.syncView();
        out.shared = posts.every((p) => Math.abs(stats(defOf(p).part).volumeFt3 - 8 / 9) < 1e-6);
        await ops.makeUnique(posts[3]);
        out.unique = new Set(posts.map((p) => p.defId)).size === 2;
        const deck = doc.insts.find((i) => defOf(i).name === 'Porch deck'), canopy = doc.insts.find((i) => defOf(i).name === 'Porch roof'), floor = doc.insts.find((i) => defOf(i).name === 'Floor');
        const n0 = doc.insts.length;
        await ops.boolean('unite', deck, posts[0]);
        out.union = [doc.insts.length === n0 - 1, stats(defOf(deck).part).volumeFt3, stats(defOf(deck).part).problems, new Set(posts.slice(0, 3).map((p) => p.defId)).size];
        await ops.boolean('intersect', floor, deck);
        out.intersectRefusedOrEmpty = document.querySelector('#status').textContent;
        const before = stats(doc.root).volumeFt3;
        await ops.explode(canopy);
        out.explode = [stats(doc.root).volumeFt3 - before, stats(doc.root).problems, doc.insts.includes(canopy)];
        await ops.explode(doc.insts.find((i) => defOf(i).name === 'Roof'));
        out.afterRoof = [stats(doc.root).bodies.length, stats(doc.root).problems];
        return out;
    });
    check('editing one post edits every copy', r.shared);
    check('make unique separates one copy', r.unique);
    check('union of deck and a post: one group, 20.89 ft³; the other posts keep their definition', r.union[0] && near(r.union[1], 20 + 8 / 9, 0.01) && r.union[2] === 0 && r.union[3] === 1, JSON.stringify(r.union));
    check('explode unites a solid group into the model', near(r.explode[0], 9 * 5.5 * 0.4, 0.01) && r.explode[1] === 0 && r.explode[2] === false, JSON.stringify(r.explode));
    console.log('    note: intersect of two groups that do not overlap →', r.intersectRefusedOrEmpty || '(no message)', '| after roof explode:', JSON.stringify(r.afterRoof));
});

await run(10, 'Follow Me on an open path, messages, undo limit, touch, themes', 11, async () => {
    await fresh();
    const r = await page.evaluate(async () => {
        const { doc, ops, K, stats, defOf } = plumbline, F = 0.3048, m = doc.root.model, q = doc.root.q, out = {};
        // an L-shaped open path on the ground and a 6" square profile standing at its start
        const path = await ops.line([[0, 0, 0], [10, 0, 0], [10, 6, 0]].map((p) => new plumbline.THREE.Vector3(...p.map((c) => c * F))));
        const prof = await K.draw.line(m, { points: [[0, -0.25, 0], [0, 0.25, 0], [0, 0.25, 0.5], [0, -0.25, 0.5]].map((p) => p.map((c) => c * F)), closed: true });
        plumbline.syncView();
        const res = await ops.followMe(path.halfEdgeIds, prof.created.faces[0]);
        const part = res && defOf(res.inst).part;
        out.open = part ? [stats(part).volumeFt3, stats(part).bodies.length, stats(part).bodies[0]?.closed, stats(part).problems] : document.querySelector('#status').textContent;
        // a curved path is refused with a clear message
        const arc = await K.draw.arcTwoPoint(m, { start: [3, 3, 0], end: [5, 3, 0], bulge: [4, 3.6, 0] });
        const p2 = await K.draw.line(m, { points: [[3, 2.8, 0], [3, 3.2, 0], [3, 3.2, 0.3], [3, 2.8, 0.3]], closed: true });
        plumbline.syncView();
        await ops.followMe(arc.value.edgeIds, p2.created.faces[0]);
        out.curved = document.querySelector('#status').textContent;
        return out;
    });
    check('open path: one closed solid of 0.25 ft² × 16\' = 4.00 ft³', Array.isArray(r.open) && near(r.open[0], 4) && r.open[1] === 1 && r.open[2] && r.open[3] === 0, JSON.stringify(r.open));
    check('a curved path gets a clear message', /straight edges only/.test(r.curved), r.curved);
    await tool('w');
    check('Follow Me without a path says what to do', /Select the path first/.test(await status()), await status());
    await tool('Space');

    // the undo list is capped at 48 steps, and a refused step changes nothing
    await fresh();
    const cap = await page.evaluate(async () => {
        const { ops, THREE, history, doc } = plumbline;
        for (let i = 0; i < 55; i++) await ops.line([new THREE.Vector3(i, 0, 0), new THREE.Vector3(i, 1, 0)]);
        const n = history.undo.length, edges = doc.root.q.counts().edgeCount;
        const refused = await ops.push('no-such-face', 1);
        return { n, edges, refused, after: history.undo.length, status: document.querySelector('#status').textContent, err: document.querySelector('#status').classList.contains('err') };
    });
    check('undo list capped at 48', cap.n === 48 && cap.edges === 55, `${cap.n} steps`);
    check('a refused edit shows its message and records nothing', cap.refused === null && cap.after === 48 && cap.err && cap.status.length > 5, cap.status);
    let undone = 0;
    for (let i = 0; i < 60; i++) { if (!(await page.evaluate(() => plumbline.undo()))) break; undone++; }
    check('48 undos, then nothing to undo', undone === 48 && (await stats()).counts.edgeCount === 7, `${undone} undone, ${(await stats()).counts.edgeCount} edges left`);

    // touch: one finger uses the tool, two fingers orbit and zoom
    await open('?sample');
    const cdp = await context.newCDPSession(page);
    const vb = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const camOf = () => page.evaluate(() => JSON.stringify(plumbline.camera()));
    const c0 = await camOf();
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [[vb.x - 60, vb.y]]);
    await touch('touchMove', [[vb.x - 60, vb.y], [vb.x + 60, vb.y]]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [[vb.x - 60 - i * 8, vb.y + i * 6], [vb.x + 60 + i * 8, vb.y + i * 6]]);
    await touch('touchEnd', []);
    await idle();
    const c1 = await camOf();
    check('two fingers orbit and zoom the camera', c0 !== c1, `${c0} → ${c1}`);
    const selBefore = await page.evaluate(() => plumbline.selection.insts.size + plumbline.selection.faces.size);
    const roofAt = await at(ft(8, 6, 11));
    await touch('touchStart', [[roofAt.x, roofAt.y]]); await touch('touchEnd', []);
    await idle();
    const selAfter = await page.evaluate(() => [...plumbline.selection.insts].map((i) => plumbline.defOf(i).name).join());
    check('one finger uses the tool (tap selects the roof)', selBefore === 0 && selAfter === 'Roof', selAfter);
    await cdp.detach();

    await page.selectOption('#theme', 'dark');
    const dark = await page.evaluate(() => getComputedStyle(document.querySelector('#top')).backgroundColor);
    await shot('theme-dark');
    await page.selectOption('#theme', 'light');
    const light = await page.evaluate(() => getComputedStyle(document.querySelector('#top')).backgroundColor);
    check('interface chrome follows light and dark themes', dark !== light, `${dark} / ${light}`);
    await page.selectOption('#theme', 'auto');
    await page.selectOption('#units', 'm');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    const metric = await page.evaluate(() => document.querySelector('#info').textContent);
    check('units switch to meters', /m³/.test(metric), metric);
    await page.selectOption('#units', 'ftin');
});

await run(11, 'What broken copies of the app once got past these checks', 11, async () => {
    await open('?sample');
    // the view shows the model: a red roof, a wall and the ground differ in color
    const [roof, wall, ground] = await colorsAt([await at(ft(8, 6, 11)), await at(ft(16, 1.5, 3)), await at(ft(18, -4, 0))]);
    const apart = (a, b) => Math.max(...a.map((c, i) => Math.abs(c - b[i])));
    check('the view shows the model: roof, wall and ground in their own colors', roof[0] > roof[2] + 60 && apart(roof, wall) > 40 && apart(wall, ground) > 10, `${roof} | ${wall} | ${ground}`);

    // the camera by mouse
    const camera = () => page.evaluate(() => plumbline.camera());
    const drag = async (button, dx, dy) => { const a = await at(ft(8, 6, 11)); await page.mouse.move(a.x, a.y); await page.mouse.down({ button }); await page.mouse.move(a.x + dx, a.y + dy, { steps: 5 }); await page.mouse.up({ button }); await drawn(); };
    const c0 = await camera();
    await drag('middle', 90, 30);
    const c1 = await camera();
    check('a middle-drag turns the camera', Math.abs(c1.yaw - c0.yaw) > 0.1 && Math.abs(c1.pitch - c0.pitch) > 0.03, `yaw ${c0.yaw} → ${c1.yaw}, pitch ${c0.pitch} → ${c1.pitch}`);
    await page.keyboard.down('Shift'); await drag('right', 80, 20); await page.keyboard.up('Shift');
    const c2 = await camera();
    check('a Shift and right-drag slides it without turning', c2.yaw === c1.yaw && c2.pitch === c1.pitch && c2.pos.some((c, i) => Math.abs(c - c1.pos[i]) > 0.1), `${c1.pos} → ${c2.pos}`);
    await page.evaluate(() => plumbline.setView('iso'));

    // a refusal after the first step: Intersect first gives a shared post its own definition, then finds no overlap with the roof
    const definitions = () => page.evaluate(() => JSON.stringify([plumbline.doc.insts.map((i) => i.defId), plumbline.doc.defs.size, plumbline.history.undo.length]));
    const before = await definitions();
    await tool('Space');
    await click(ft(4.5, -4.75, 3));
    await page.keyboard.down('Shift'); await click(ft(8, 6, 11)); await page.keyboard.up('Shift');
    const pair = await page.evaluate(() => [...plumbline.selection.insts].map((i) => plumbline.defOf(i).name).join());
    await page.click('[data-cmd="g-intersect"]'); await drawn();
    const refused = await page.evaluate(() => document.querySelector('#status').classList.contains('err'));
    check('an action refused at its second step is taken back whole', pair === 'Post,Roof' && refused && (await definitions()) === before, `${pair}: ${await status()}`);

    // save to a file, change the model, open the file
    const text = () => page.evaluate(() => JSON.stringify(plumbline.serialize(), (k, v) => (k === 'version' || k === 'since' ? undefined : v)));
    const saved = await downloadOf('save'), was = await text();
    await page.click('[data-cmd="new"]'); await drawn();
    if (saved) {
        const chooser = page.waitForEvent('filechooser');
        await page.click('[data-cmd="open"]');
        await (await chooser).setFiles(saved.path);
        await page.waitForFunction(() => document.querySelector('#status').textContent === 'Opened.');
    }
    check('Save delivers a file, and Open brings the same model back from it', saved?.name === 'model.plumbline.json' && (await text()) === was, saved ? `${saved.bytes.length} bytes` : 'no file arrived');

    await fresh();
    await boxFromOrigin(6, 4, 3);
    // paint a face, then split it
    await tool('b'); await click(ft(1.5, 0, 1.5));
    await tool('l'); await click(ft(3, 0, 0)); await click(ft(3, 0, 3));
    const halves = await page.evaluate(() => { const { q, colors } = plumbline.doc.root, front = q.faceIds().filter((f) => q.face(f).normal[1] < -0.9); return [front.length, ...front.map((f) => colors.get(f) || 'none')]; });
    check('a painted face that is split keeps its paint on both halves', halves[0] === 2 && halves[1] !== 'none' && halves[1] === halves[2], halves.join());
    // Delete
    await tool('Space'); await click(ft(3, 2, 3)); await key('Delete'); await drawn();
    check('Delete erases the selected face', (await stats()).counts.faceCount === 6 && !(await stats()).bodies[0].closed, JSON.stringify((await stats()).counts));
    await key('Control+z'); await drawn();
    // a negative length goes the other way
    await tool('p'); await click(ft(3, 2, 3));
    { const a = await at(ft(3, 2, 3)); await page.mouse.move(a.x, a.y - 40, { steps: 4 }); }
    await type(`-1'`);
    const lengths = await page.evaluate(() => [plumbline.parseLength(`-6"`, 'ftin') / 0.0254, plumbline.parseLength(`-1' 6"`, 'ftin') / 0.0254, plumbline.parseLength('-2.4', 'm')]);
    check('a negative length goes the other way: −1\' takes the 3\' box to 2\'', near((await stats()).volumeFt3, 48) && near(lengths[0], -6) && near(lengths[1], -18) && lengths[2] === -2.4, `${(await stats()).volumeFt3?.toFixed(2)} ft³, ${lengths.map((l) => l.toFixed(2)).join(', ')}`);
    // turn a group with the pointer to 62°, which snaps to 60°
    await tool('Space'); await click(ft(1.5, 0, 1), { count: 3 }); await key('g'); await drawn();
    await page.evaluate(() => plumbline.setView('top'));
    await tool('q');
    await click([0, 0, 0]); await click(ft(7, 0, 0));
    await click(ft(7 * Math.cos(62 * Math.PI / 180), 7 * Math.sin(62 * Math.PI / 180), 0));
    const turned = await page.evaluate(() => { const e = plumbline.doc.insts[0].matrix.elements; return Math.atan2(e[1], e[0]) * 180 / Math.PI; });
    check('a turn by the pointer to 62° snaps to 60°', near(turned, 60, 1e-6), `${turned.toFixed(4)}°`);

    // settings outlive the page
    await page.selectOption('#units', 'mm'); await page.selectOption('#theme', 'dark');
    await open('?empty');
    const kept = await page.evaluate(() => [document.querySelector('#units').value, plumbline.state.units, document.querySelector('#theme').value, document.documentElement.dataset.theme]);
    check('units and theme are remembered after a reload', kept[0] === 'mm' && kept[1] === 'mm' && kept[2] === 'dark', kept.join());
    await page.selectOption('#units', 'ftin'); await page.selectOption('#theme', 'auto');
});

await run(12, 'Third-party licenses open beside the model', 7, async () => {
    const wide = page.viewportSize();
    await page.setViewportSize({ width: 600, height: 860 });
    await open('?empty');
    await page.evaluate(() => plumbline.ops.line([new plumbline.THREE.Vector3(0, 0, 0), new plumbline.THREE.Vector3(1, 0, 0)]));
    const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
    const opened = async (act) => {
        const [tab] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }), act()]);
        await tab.waitForLoadState();
        const t = { url: tab.url(), text: await tab.evaluate(() => document.body.innerText), opener: await tab.evaluate(() => window.opener) };
        await tab.close();
        return t;
    };
    // backward from the page's last control, as a person with only a keyboard would
    let stops = 0;
    while (stops < 60 && (await focused()) !== 'licenses') { await page.keyboard.press('Shift+Tab'); stops++; }
    const seen = await page.evaluate(() => {
        const e = document.querySelector('#licenses'); if (!e) return null;
        const r = e.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e };
    });
    check('at 600 px, Tab reaches the link and brings it into view', (await focused()) === 'licenses' && seen?.hit && seen.left >= 0 && seen.right <= 600, `${stops} presses, ${JSON.stringify(seen)}`);
    const byKey = await opened(() => page.keyboard.press('Enter'));
    check('Enter opens the notices in a new tab', byKey.url.endsWith('/THIRD-PARTY-NOTICES.txt') && byKey.opener === null && byKey.text.includes('Copyright © 2010-2025 three.js authors'), byKey.url);
    const byClick = await opened(() => page.click('#licenses'));
    check('a click does too, and the keyboard returns to the model', byClick.url === byKey.url && (await focused()) === 'CANVAS', await focused());
    check('the page keeps its model', page.url() === base + '?empty' && (await stats()).counts.edgeCount === 1);
    // a value typed while the link has the focus still belongs to the tool
    await page.focus('#licenses');
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    check('Enter after a typed value applies the value', context.pages().length === 1 && /5/.test(await status()), await status());
    // a common laptop width: a bar that needs more scrolls, and hides its end
    await page.setViewportSize({ width: 1280, height: 800 });
    const top = await page.evaluate(() => { const e = document.querySelector('#top'); return { needs: e.scrollWidth, has: e.clientWidth }; });
    check('at 1280 px, the top bar shows all it holds', top.needs <= top.has, JSON.stringify(top));
    await page.setViewportSize(wide);
});

await run(13, 'Paint is a color, and the info panel shows text', 4, async () => {
    await fresh();
    await boxFromOrigin(4, 4, 4);
    const paint = (color) => page.evaluate(async (color) => {
        const { ops, doc, history } = plumbline, front = doc.root.q.faceIds().find((f) => doc.root.q.face(f).normal[1] < -0.9), steps = history.undo.length;
        const done = await ops.paint([front], color);
        return { done, steps: history.undo.length - steps, colors: [...doc.root.colors.values()] };
    }, color);
    const refused = [];
    for (const value of ['<b>red</b>', 'red', '#12345', '#1234567', 'url(x)', 7, {}]) { const r = await paint(value); refused.push(r.done === null && r.steps === 0 && !r.colors.length); }
    check('paint that is not written as #rrggbb is refused, and nothing changes', refused.every(Boolean) && /#rrggbb/.test(await status()), `${refused} ${await status()}`);
    const kept = [await paint('#C96F4A'), await paint(null)];
    check('a color paints the face, and no color takes it off', kept[0].done && kept[0].colors.join() === '#C96F4A' && kept[1].done && !kept[1].colors.length, JSON.stringify(kept));
    // a file whose paint value is not a color: the panel shows what is written there
    await paint('#c96f4a');
    await page.evaluate(() => plumbline.openText(JSON.stringify(plumbline.serialize()).replace('"#c96f4a"', '"<b>red</b>"')));
    await drawn();
    await tool('Space'); await click(ft(2, 0, 2));
    const panel = await page.evaluate(() => { const e = document.querySelector('#info'); return { text: e.textContent, inside: [...new Set([...e.querySelectorAll('*')].map((x) => x.tagName))].join() }; });
    check('a paint value from a file is shown as text', panel.inside === 'DT,DD' && panel.text.endsWith('Paint<b>red</b>'), JSON.stringify(panel));
});

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
if (only && groups !== only.length) { console.log(`Failed: --only ${only.join()} names ${only.length} groups, and ${groups} of them exist.`); process.exitCode = 1; }
if (failed.length) { console.log('Failed:\n' + failed.map((f) => `  ${f.group} — ${f.name}${f.detail ? ' (' + f.detail + ')' : ''}`).join('\n')); process.exitCode = 1; }
