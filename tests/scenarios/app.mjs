// What every scenario uses: `test` with the fixture `app`, which opens Plumbline
// and drives it as a user does, and reads it through the test hook alone (D005).
// Every point and length here is in feet, and every volume in cubic feet.
import { test as base, expect } from '@playwright/test';
import * as K from '@commonplace-technologies/kernel';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Coverage, noting } from '../../build/coverage.mjs';
import { fileNamed } from '../../build/names.mjs';
import { serve } from '../../build/serve.mjs';
import config from '../../playwright.config.mjs';
import { skippedBrowserTest } from '../quarantine.mjs';
import { countPages } from './counted.mjs';
import { limitOf } from './engines.mjs';

export { expect, K };
export const FT = 0.3048;
const meters = (p) => p.map((c) => c * FT);
const feet = (p) => p.map((c) => c / FT);
/** What the fixtures note when the policy refuses a style sheet in the page itself. */
const EMPTY_STYLE = /^style-src-elem: inline$|^Refused to apply a stylesheet because its hash/;

/** The address of a file of the site, as a pattern for a route. `name` is the name without its hash, such as `kernel.js`. */
export const addressOf = (name) => `**/${fileNamed(config.use.root, name)}`;

/** Waits until the application has started. The page loads first: boot.js loads the application then, or says why it cannot. */
export async function started(page) {
    const failure = await page.waitForFunction(() =>
        'plumbline' in window ? 'none' : document.querySelector('[role=alert]:has(#start-details)')?.textContent,
    );
    if ((await failure.jsonValue()) !== 'none') throw new Error(await failure.jsonValue());
    await page.evaluate(() => plumbline.ready);
}

export class App {
    #address;
    #violations;
    #direct;
    #opened = false;
    #errors = [];
    #problems = [];
    #pointer = { x: 0, y: 0 };
    #clicked = { at: 0, x: 0, y: 0 };
    #tabs = [];
    constructor(page, address, violations = [], direct = false) {
        this.page = page;
        this.#address = address;
        this.#violations = violations;
        this.#direct = direct;
        page.on('pageerror', (e) => this.#errors.push(e.message));
        page.on('console', (m) => {
            if (m.type() === 'error') this.#errors.push(m.text());
        });
    }

    // ── Opening ──

    /**
     * Opens the application: an empty model, or `?sample` for the sample building. A tab opened by such a link is
     * not autosaved. '' is the plain address: the stored model, or the sample when there is none, and autosave.
     */
    async open(query = '?empty') {
        if (this.#opened) await this.#collect();
        await this.page.goto(this.#address + query);
        await started(this.page);
        this.#opened = true;
        await this.#collect();
    }
    /** Opens the page again as a returning user does, once the autosave is written. The scenario starts with `open('')`. */
    async reload() {
        await this.idle();
        if (new URL(this.page.url()).search)
            throw new Error("A tab that a link opened is not autosaved: begin with `await app.open('')`.");
        await this.open('');
    }
    /** A second tab, not yet opened. It shares the storage of the first. */
    async another() {
        const tab = new App(await this.page.context().newPage(), this.#address, this.#violations, this.#direct);
        this.#tabs.push(tab);
        return tab;
    }
    /** Takes what the page noted. The first call on a page also starts the check of the document after every edit. */
    async #collect() {
        const { errors, problems } = await this.page.evaluate(() => ({
            errors: plumbline.errors(),
            problems: plumbline.problems(),
        }));
        this.#errors.push(...errors);
        this.#problems.push(...problems);
    }
    /** After every scenario: nothing was thrown, and the kernel finds nothing wrong with any state the model was in. */
    async finish() {
        if (!this.#opened) throw new Error('The scenario did not open the application: begin with `await app.open()`.');
        await this.drawn();
        await this.#collect();
        expect([...new Set(this.#errors)], 'no error on the page').toEqual([]);
        expect(this.#problems, 'no problem in the model after any edit').toEqual([]);
        for (const tab of this.#tabs) if (!tab.page.isClosed()) await tab.finish();
    }

    // ── Waiting ──

    /** No document is being opened, the queue is empty and the view shows its result. Every action below ends with this. */
    async drawn() {
        await this.page.evaluate(() => plumbline.drawn());
    }
    /** Also no autosave is waiting, and no point is about to be remembered for snapping. */
    async idle() {
        await this.page.evaluate(() => plumbline.idle());
    }

    // ── Pointer and keyboard ──

    /** Where a model point is on the page, seen or not. */
    screenOf(p) {
        return this.page.evaluate((q) => plumbline.screenOf(q), meters(p));
    }
    /** The same for many points at once. */
    screens(points) {
        return this.page.evaluate((list) => list.map((q) => plumbline.screenOf(q)), points.map(meters));
    }
    /** Where the pointer reaches a model point. A point it cannot reach fails the scenario by name. */
    async at(p) {
        const s = await this.screenOf(p);
        if (!s.onCanvas)
            throw new Error(
                `the point ${p.map((c) => c.toFixed(2)).join(', ')} (feet) is not on the canvas: it falls at ${s.x.toFixed(0)}, ${s.y.toFixed(0)}`,
            );
        return s;
    }
    async #moveTo({ x, y }) {
        this.#pointer = { x, y };
        await this.page.mouse.move(x, y, { steps: 4 });
        await this.drawn();
    }
    /** Rests the pointer on a model point. */
    async hover(p) {
        await this.#moveTo(await this.at(p));
    }
    /** Moves the pointer by pixels from where it is: for a direction when the size is typed. */
    async nudge(dx, dy) {
        await this.#moveTo({ x: this.#pointer.x + dx, y: this.#pointer.y + dy });
    }
    /**
     * Clicks a model point `count` times, with a key held if `hold` names one. Two calls at one place never make a
     * double-click: the application counts presses within 380 ms, and a fast computer needs less for what lies between.
     */
    async click(p, { count = 1, hold = null } = {}) {
        if (hold) await this.page.keyboard.down(hold);
        await this.hover(p);
        const s = await this.at(p);
        const last = this.#clicked;
        if (Math.hypot(s.x - last.x, s.y - last.y) < 7)
            await this.page.waitForFunction((end) => Date.now() > end, last.at + 380);
        // One call, so that Playwright sends all presses at once. With a call for each, a trace takes a snapshot between
        // them, and on a slow machine the next press comes too late for a double-click. In Firefox each press still waits
        // until the page has handled the one before, so there more than 380 ms of work on the first has the same effect.
        await this.page.mouse.click(s.x, s.y, { clickCount: count });
        this.#clicked = { at: Date.now(), x: s.x, y: s.y };
        if (hold) await this.page.keyboard.up(hold);
        await this.drawn();
    }
    /** Presses on a model point, moves by pixels or to another point, and releases. */
    async drag(from, to, { button = 'left', hold = null } = {}) {
        const a = await this.at(from),
            b = Array.isArray(to) ? await this.at(to) : { x: a.x + to.dx, y: a.y + to.dy };
        await this.page.mouse.move(a.x, a.y);
        if (hold) await this.page.keyboard.down(hold);
        await this.page.mouse.down({ button });
        await this.page.mouse.move(b.x, b.y, { steps: 6 });
        await this.page.mouse.up({ button });
        if (hold) await this.page.keyboard.up(hold);
        this.#pointer = b;
        await this.drawn();
    }
    /** Turns the wheel over a model point: away from the user is negative and zooms in. Waits for the view to follow. */
    async wheel(p, delta) {
        await this.hover(p);
        const near = p.map((c) => c + 1),
            was = await this.screenOf(near);
        await this.page.mouse.wheel(0, delta);
        await this.page.waitForFunction(([q, x]) => plumbline.screenOf(q).x !== x, [meters(near), was.x]);
        await this.drawn();
    }
    /** Presses keys one after another: `r`, `Space`, `ArrowUp`, `Control+z`. */
    async press(...keys) {
        for (const k of keys) {
            await this.page.keyboard.press(k);
            await this.drawn();
        }
    }
    /** Types into the measurements box and presses Enter. */
    async type(text) {
        await this.page.keyboard.type(text);
        await this.press('Enter');
    }
    /** Clicks a button by its command, such as `undo` or `g-union`. */
    async command(name) {
        await this.page.click(`[data-cmd="${name}"]`);
        await this.drawn();
    }
    /** Clicks a button of the notices over the viewport by its label. */
    async choose(label) {
        const button = this.page.locator('#notices').getByRole('button', { name: label, exact: true });
        await expect(button, `a notice offers “${label}”`).toBeVisible();
        await button.click();
        await this.drawn();
    }
    /** What a command, or another action such as `() => app.choose('Save a file')`, downloads, or null when nothing arrives. */
    async download(action) {
        const arrives = this.page.waitForEvent('download', { timeout: 10_000 }).catch(() => null);
        await (typeof action === 'string' ? this.command(action) : action());
        const file = await arrives;
        return (
            file && {
                name: file.suggestedFilename(),
                path: await file.path(),
                bytes: fs.readFileSync(await file.path()),
            }
        );
    }
    /** Opens a file with the Open button: a path, or `{ name, mimeType, buffer }`. */
    async openFile(file) {
        const { undo, status } = await this.session(),
            chooser = this.page.waitForEvent('filechooser');
        await this.page.click('[data-cmd="open"]');
        await (await chooser).setFiles(file);
        // it was opened, or the user is told why not
        await this.page.waitForFunction(
            ([u, text]) => {
                const s = plumbline.session();
                return s.undo !== u || s.status.text !== text;
            },
            [undo, status.text],
        );
        await this.drawn();
    }
    /** Opens the model again with its first group so many meters out along the red axis, farther than a size can be typed. */
    async openFar(x) {
        const file = await this.contents();
        file.insts[0].matrix[12] = x;
        await this.openFile({
            name: 'far.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(file)),
        });
    }

    // ── Reading ──

    status() {
        return this.page.evaluate(() => plumbline.session().status.text);
    }
    session() {
        return this.page.evaluate(() => plumbline.session());
    }
    /** The notices over the viewport, each as its text and then its buttons in brackets: `Restored your last model. [Close]`. */
    notices() {
        return this.page.evaluate(() =>
            [...document.querySelectorAll('.notice')].map((n) =>
                [
                    n.querySelector('p').textContent,
                    ...[...n.querySelectorAll('button')].map((b) => `[${b.textContent}]`),
                ].join(' '),
            ),
        );
    }
    /** The label beside the cursor, or '' when there is none. */
    snap() {
        return this.page.evaluate(() => {
            const e = /** @type {HTMLElement} */ (document.querySelector('#snaplabel'));
            return e.style.display === 'none' ? '' : e.textContent;
        });
    }
    /** The entity info panel as text: its title, then its rows. */
    info() {
        return this.page.evaluate(() =>
            ['#info-title', '#info'].map((s) => document.querySelector(s).textContent).join('|'),
        );
    }
    /** A picture of the page as the user sees it, or of the part `clip` names. Use it in place of `page.screenshot()`. */
    async screen(clip) {
        const frames = () =>
            this.page.evaluate(async () => {
                for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
            });
        await frames(); // the browser shows what was drawn with its next frame
        const lists = [this.#errors, this.#violations],
            known = lists.map((list) => list.length),
            picture = await this.page.screenshot({ clip });
        await frames(); // what the page reports of this has arrived
        // In WebKit, Playwright adds an empty style sheet for each picture, which the policy refuses. Nothing else is forgiven.
        if (this.page.context().browser().browserType().name() === 'webkit')
            for (const [i, list] of lists.entries())
                list.push(...list.splice(known[i]).filter((text) => !EMPTY_STYLE.test(text)));
        return picture;
    }
    /**
     * The color the user sees at each model point, as [red, green, blue] from 0 to 255, from a picture of the page.
     * For a thin line, `reach` takes all pixels within so many of the point, and `pick` chooses the line's among them.
     */
    async colors(points, { reach = 0, pick = ([only]) => only } = {}) {
        const at = await Promise.all(points.map((p) => this.at(p))),
            png = (await this.screen()).toString('base64');
        const found = await this.page.evaluate(
            async ({ png, at, reach }) => {
                const image = await createImageBitmap(
                    new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
                );
                const c = new OffscreenCanvas(image.width, image.height).getContext('2d'),
                    size = 2 * reach + 1;
                c.drawImage(image, 0, 0);
                return at.map(({ x, y }) => {
                    const { data } = c.getImageData(Math.round(x) - reach, Math.round(y) - reach, size, size);
                    return Array.from({ length: size * size }, (_, i) => [...data.slice(4 * i, 4 * i + 3)]);
                });
            },
            { png, at, reach },
        );
        return found.map((pixels) => pick(pixels));
    }

    /**
     * The model in feet: `{ faces, edges, vertices, solids, open, volume, box }` of the ungrouped geometry, and
     * `groups`, each with the same members as placed, and `id`, `name`, `definition`, `matrix`.
     */
    async model() {
        const { root, definitions, instances } = await this.page.evaluate(() => plumbline.read());
        const byId = new Map(definitions.map((d) => [d.id, d]));
        const placed = ({ counts, volume, bounds }, m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) => {
            const corners = !bounds
                ? []
                : [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
                      place(
                          m,
                          [0, 1, 2].map((k) => ((i >> k) & 1 ? bounds.max : bounds.min)[k]),
                      ),
                  );
            return {
                ...counts,
                volume: volume === null ? null : (volume * Math.abs(determinant(m))) / FT ** 3,
                box: boxOf(corners.map(feet)),
            };
        };
        return {
            ...placed(byId.get(root)),
            groups: instances.map((i) => ({ ...i, ...placed(byId.get(i.definition), i.matrix) })),
        };
    }
    /** The document as it would be saved. An unchanged document gives the same every time. */
    async contents() {
        return JSON.parse(await this.page.evaluate(() => plumbline.save()));
    }
    /** The saved document read by the kernel here in Node, for questions the hook does not answer: `root` first, then each group. */
    async parts() {
        await K.loadKernel();
        const { root, defs, insts } = JSON.parse(await this.page.evaluate(() => plumbline.save()));
        const part = ({ mesh, colors }, rest) => {
            const r = K.loadModel(mesh, { tolerances: 'keep' });
            if (r.ok === false) throw new Error(`The kernel could not read the saved model: ${r.error?.message}`);
            return { ...rest, q: K.query(r.model), colors: new Map(colors) };
        };
        return [
            part(root, { name: 'Model', matrix: null }),
            ...insts.map((i) => {
                const d = defs.find((x) => x.id === i.defId);
                return part(d, { name: d.name, matrix: i.matrix });
            }),
        ];
    }

    // ── Set-up without the pointer, and direct scenarios ──

    /** Turns the view: `iso`, `top`, `front`, `right`, `back`, `left`, or `fit` to show the whole model. */
    async view(name) {
        await this.page.evaluate((v) => plumbline.view(v), name);
        await this.drawn();
    }
    /** Runs an operation of the application by name. Only for a scenario with "direct" in its title. */
    async run(name, args) {
        if (!this.#direct) throw new Error('A scenario that acts through run() has "direct" in its title.');
        return this.#run(name, args);
    }
    async #run(name, args) {
        return this.page.evaluate(([n, a]) => plumbline.run(n, a), [name, args]);
    }
    async #setUp(name, args) {
        const r = await this.#run(name, args);
        if (!r.ok) throw new Error(`Set-up failed: ${name}: ${r.error.message}`);
        return r.value;
    }
    /** Set-up: a rectangle on the ground with a corner at the origin. Answers with its face. */
    async rectangle(w, d) {
        const { faces } = await this.#setUp('rectangle', {
            corners: [
                [0, 0, 0],
                [w, 0, 0],
                [w, d, 0],
                [0, d, 0],
            ].map(meters),
        });
        await this.view('fit');
        return faces[0];
    }
    /** Set-up: a box with a corner at the origin. */
    async box(w, d, h) {
        await this.#setUp('push', { face: await this.rectangle(w, d), distance: h * FT });
        await this.view('fit');
    }
    /** Set-up: half a cylinder that stands on the red axis from the origin. */
    async halfCylinder(radius, h) {
        await this.#setUp('arc', {
            start: [0, 0, 0],
            end: meters([2 * radius, 0, 0]),
            bulge: meters([radius, radius, 0]),
        });
        const { faces } = await this.#setUp('line', { points: [[0, 0, 0], meters([2 * radius, 0, 0])] });
        await this.#setUp('push', { face: faces[0], distance: h * FT });
        await this.view('fit');
    }
    /** Set-up: separate lines, each a step to undo. */
    async lines(list) {
        for (const points of list) await this.#setUp('line', { points: points.map(meters) });
    }
}

// matrices as the application saves them: 16 numbers, column by column
/** @type {(matrix: number[], point: number[]) => number[]} */
const place = (m, [x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]);
const determinant = (m) =>
    m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
/** The lowest x, y and z of some points, then the highest. */
export const boxOf = (points) =>
    [Math.min, Math.max].flatMap((f) => [0, 1, 2].map((k) => f(...points.map((p) => p[k]))));
/** Volume, bounds and corners of all that is placed in the document, in feet, from the kernel's reading of a save. */
export function sizeOf(parts) {
    let volume = 0;
    const corners = [];
    for (const { q, matrix } of parts) {
        if (!q.counts().faceCount) continue;
        volume += (q.massProperties().volume * (matrix ? Math.abs(determinant(matrix)) : 1)) / FT ** 3;
        for (const v of q.vertexIds()) corners.push(feet(matrix ? place(matrix, q.position(v)) : q.position(v)));
    }
    return { volume, box: boxOf(corners), corners };
}

/** Runs in every page before its own scripts. It reports what broke the policy, and the contacts that are no request. */
function reportFromPage() {
    document.addEventListener('securitypolicyviolation', (e) => {
        // WebKit puts a style of its own into the page it makes of a plain text, such as the license notices
        if (document.contentType !== 'text/plain')
            reportViolation(`${e.effectiveDirective}: ${e.blockedURI || 'inline'}`);
    });
    // These go past the proxy of the fixture `elsewhere`, so that a page makes one is the finding.
    for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport'])
        window[name] &&= new Proxy(window[name], {
            construct(type, args) {
                reportViolation(`contact: ${name}`);
                return new type(...args);
            },
        });
    // This browser ignores hints such as `preconnect`, and others obey them. The policy allows them.
    const links = document.getElementsByTagName('link'),
        known = new Set(['']); // a link without an address
    new MutationObserver(() => {
        for (const { rel, href } of links) {
            if (known.has(href)) continue;
            known.add(href);
            const { protocol, host } = new URL(href);
            // Firefox puts files of its own, at the last two, into the pages it makes of a plain text and of an error
            if (!['data:', 'resource:', 'chrome:'].includes(protocol) && host !== location.host)
                reportViolation(`contact: ${href} (${rel})`);
        }
    }).observe(document, { subtree: true, childList: true, attributeFilter: ['href'] });
}

/** @typedef {import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions} PageArgs */
/** @typedef {import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions} WorkerArgs */
/** @typedef {{ contact: (target: string) => void, proxy: { server: string, bypass: string } }} Elsewhere */
/** @type {import('@playwright/test').Fixtures<{ app: App, violations: string[], quarantine: void, engines: void }, { root: string, coverage: Coverage | null, address: string, elsewhere: Elsewhere }, PageArgs, WorkerArgs>} */
const fixtures = {
    root: [null, { option: true, scope: 'worker' }],
    // With PLUMBLINE_COVERAGE=<folder>, notes there what the pages ran of the application (build/coverage.mjs).
    coverage: [
        async ({ root: _ }, use) => {
            const folder = process.env.PLUMBLINE_COVERAGE,
                coverage = folder ? new Coverage('browser') : null;
            await use(coverage);
            await noting(() => coverage?.write(path.resolve(folder)));
        },
        { scope: 'worker' },
    ],
    context: async ({ context, coverage, root, browserName }, use) => {
        const finish = coverage && browserName === 'chromium' ? countPages(context, coverage, root) : () => {};
        await use(context);
        await finish();
    },
    address: [
        async ({ root, browserName }, use) => {
            // This header makes Firefox and WebKit start the page in another process, and then Playwright sometimes waits
            // for ever for the page to open. tests/site.test.mjs tests the header.
            const without = browserName === 'chromium' ? [] : ['cross-origin-opener-policy'],
                server = await serve(root, 0, without);
            await use(`http://127.0.0.1:${server.address().port}/`);
            server.close();
            server.closeAllConnections();
        },
        { scope: 'worker' },
    ],
    // Stands for every other site: a proxy that answers nothing and tells what it was asked. It also sees what Playwright
    // does not report: sockets, what a shared worker asks for, and what a page sends while it is left.
    elsewhere: [
        async ({ address }, use) => {
            const server = http.createServer((request, response) => {
                witness.contact(request.url);
                response.writeHead(502).end();
            });
            server.on('connect', (request, socket) => {
                witness.contact(request.url);
                socket.on('error', () => {}).end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
            });
            await new Promise((done) => server.listen(0, '127.0.0.1', done));
            const witness = {
                contact: (_target) => {},
                proxy: { server: `http://127.0.0.1:${server.address().port}`, bypass: new URL(address).hostname },
            };
            await use(witness);
            server.close();
            server.closeAllConnections();
        },
        { scope: 'worker' },
    ],
    proxy: ({ elsewhere }, use) => use(elsewhere.proxy),
    // What any page of a scenario did against the content security policy, and each contact with another site, which the
    // policy does not always stop. A scenario that ends with an entry here fails.
    violations: [
        async ({ context, address, elsewhere }, use) => {
            const found = [],
                own = new URL(address).host;
            const contact = (url) => {
                if (!/^(blob|data):/.test(url) && new URL(url).host !== own) found.push(`contact: ${url}`);
            };
            await context.exposeBinding('reportViolation', (_, text) => found.push(text));
            await context.addInitScript(reportFromPage);
            context.on('console', (m) => {
                if (/content security policy/i.test(m.text()) && !m.page()?.url().endsWith('.txt'))
                    found.push(m.text());
            });
            context.on('request', (r) => contact(r.url()));
            elsewhere.contact = (target) => found.push(`contact: ${target}`);
            await use(found);
            // what a page has reported arrives before its answer to this
            for (const page of context.pages())
                await page.evaluate(() => {}).catch((e) => found.push(`a page did not answer: ${e.message}`));
            expect(found, 'nothing against the content security policy, and no contact with another site').toEqual([]);
        },
        { auto: true },
    ],
    // before every test: one in quarantine runs only in the nightly run. count.mjs takes no other skipped test.
    quarantine: [
        async ({ root: _ }, use, info) => {
            const entry = skippedBrowserTest(path.join(import.meta.dirname, '../..'), info.file, info.title);
            info.skip(!!entry, `in quarantine: issue ${entry?.issue}`);
            await use();
        },
        { auto: true },
    ],
    // and one that an engine cannot do runs only in the others
    engines: [
        async ({ browserName }, use, info) => {
            const entry = limitOf(browserName, info);
            info.skip(!!entry, `not in ${browserName}: ${entry?.limit}`);
            await use();
        },
        { auto: true },
    ],
    app: async ({ page, address, violations }, use, info) => {
        const app = new App(page, address, violations, /\bdirect\b/.test(info.title));
        await use(app);
        await app.finish();
    },
};
export const test = base.extend(fixtures);
