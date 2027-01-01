// What a hostile page or name cannot do (D008): contact another site unnoticed, or break what the page shows and exports.
// build.spec.mjs tests the policy itself, and tests/reader.test.mjs the limits of a file.
import { readStep } from '@commonplace-technologies/kernel-step';
import { expect, FT, K, started, test } from './app.mjs';

test('a scenario fails when a page contacts another site in any way, even where no policy stops it', async ({
    page,
    address,
    violations,
}) => {
    await page.route(address, async (route) => {
        const response = await route.fetch(),
            { 'content-security-policy': sent, ...headers } = response.headers(),
            whole = await response.text(),
            body = whole.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
        expect(sent && body !== whole, 'both copies of the policy are taken away').toBeTruthy();
        await route.fulfill({ response, headers, body });
    });
    for (const name of ['worker', 'shared-worker'])
        await page.context().route(`**/${name}.js`, (route) =>
            route.fulfill({
                contentType: 'text/javascript',
                body: `fetch('https://${name}.invalid/').catch(() => {}); new WebSocket('wss://${name}-socket.invalid/');`,
            }),
        );
    await page.goto(address);
    await started(page);
    expect(violations, 'the application itself contacts nobody').toEqual([]);

    const ways = await page.evaluate(() => {
        const add = (tag, members) => {
            const e = Object.assign(document.createElement(tag), members);
            document.body.append(e);
            return e;
        };
        const ways = {
            fetch: (url) => fetch(url).catch(() => {}),
            beacon: (url) => navigator.sendBeacon(url, 'x'),
            events: (url) => {
                const source = new EventSource(url);
                source.onerror = () => source.close(); // it would try again
            },
            socket: (url) => new WebSocket(url),
            image: (src) => add('img', { src }),
            style: (href) => add('link', { rel: 'stylesheet', href }),
            script: (src) => add('script', { src }),
            module: (url) => import(url).catch(() => {}),
            frame: (src) => add('iframe', { src }),
            prefetch: (href) => add('link', { rel: 'prefetch', href }),
            preconnect: (href) => add('link', { rel: 'preconnect', href }),
            icon: (href) => add('link', { rel: 'icon', href }),
            tab: (href) => add('a', { href, target: '_blank', rel: 'noopener' }).click(),
            WebTransport: (url) => new WebTransport(url).ready.catch(() => {}),
            ...Object.fromEntries(
                ['RTCPeerConnection', 'webkitRTCPeerConnection'].map((name) => [name, () => new window[name]()]),
            ),
        };
        // not every engine has all of these
        for (const name of ['WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection'])
            if (!(name in window)) delete ways[name];
        for (const [name, go] of Object.entries(ways)) go(`https://${name}.invalid/`);
        new Worker('./worker.js');
        new SharedWorker('./shared-worker.js');
        // and what a page may do: read what it made itself
        fetch(URL.createObjectURL(new Blob(['x'])));
        fetch('data:,x');
        return Object.keys(ways);
    });
    const workers = ['worker', 'worker-socket', 'shared-worker', 'shared-worker-socket'];
    const noticed = () =>
        [...new Set(violations.map((v) => v.replace(/^contact: (\w+:\/\/)?|\.invalid.*$/g, '')))].sort();
    await expect.poll(noticed).toEqual([...ways, ...workers].sort());

    await page.evaluate(() => addEventListener('pagehide', () => navigator.sendBeacon('https://leaving.invalid/')));
    await page.goto(address);
    await started(page);
    await expect.poll(noticed, 'a last message from a page that is left').toContain('leaving');
    await page.route('https://this-tab.invalid/', (route) => route.abort());
    await page.evaluate(() => {
        location.href = 'https://this-tab.invalid/';
    });
    await expect.poll(noticed, 'this tab leaves for another site').toContain('this-tab');
    violations.length = 0; // a scenario that leaves one here fails
});

// Names that mean something to a page, to one of the exported formats, or to a program that prints them.
const PLAIN = 'Group',
    NAMES = [
        PLAIN,
        `"double" and 'single' quotes`,
        'two\nlines\r\nand\ta tab',
        'back\\slash \\n \\',
        'brackets ) and ( and )) >> ]',
        '%s %n %d %1$s %% $& $1 {0} $(name)',
        'bell \u0007, escape \u001b[31m, nothing \u0000, delete \u007f',
        '<b>bold</b> &amp; <img src=x onerror=alert(1)>',
        "');\nENDSEC;\nEND-ISO-10303-21;",
        'endsolid plumbline\nsolid other',
        'endobj\nendstream\ntrailer\n%%EOF',
        '家 דלת باب Дом',
        '\u{1f3e0} \u{1f469}\u200d\u{1f469}\u200d\u{1f467}',
    ];

/** Opens a model with a box of 2 feet in a group for each name, a meter apart. */
async function openNamed(app) {
    await app.open();
    await app.box(2, 2, 2);
    await app.click([1, 0, 1], { count: 3 });
    await app.press('g');
    const file = await app.contents(),
        [group] = file.defs,
        [{ matrix }] = file.insts;
    file.defs = NAMES.map((name, i) => ({ ...group, id: `d${i}`, name }));
    file.insts = NAMES.map((_, i) => ({ id: `i${i}`, defId: `d${i}`, matrix: matrix.with(12, i) }));
    await app.openFile({
        name: 'names.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
    });
    expect((await app.model()).groups.map((g) => g.name)).toEqual(NAMES);
}

test('the page shows the name of a group as it is written, whatever it holds', async ({ app, page }) => {
    await openNamed(app);
    const rows = page.locator('#outline button'),
        text = (selector) => page.locator(selector).textContent();
    expect(await rows.evaluateAll((list) => list.map((e) => e.textContent))).toEqual(NAMES);
    for (const [i, name] of NAMES.entries()) {
        await rows.nth(i).click();
        expect(await text('#info-title')).toBe(`Group “${name}”`);
        // a field of one line leaves the line breaks out
        await expect(page.locator('#group-name')).toHaveValue(name.replace(/[\r\n]/g, ''));
        await rows.nth(i).dblclick();
        expect(await app.status()).toBe(`Editing “${name}”. Every copy changes with it. Press Esc when done.`);
        expect(await text('#ctxname')).toBe(`Editing “${name}”`);
        expect(await text('#info-title')).toBe(`Inside “${name}”`);
        await app.press('Escape');
    }
    const inside = page.locator(['#outline button *', '#info-title *', '#status *', '#ctxname *'].join());
    await expect(inside, 'and none of it became an element').toHaveCount(0);
    expect(
        (await app.model()).groups.map((g) => g.name),
        'looking at a name does not change it',
    ).toEqual(NAMES);
});

/** The title and the objects of a PDF, when its table of contents and the length of each drawing are right. */
function readPdf(bytes) {
    const text = bytes.toString('latin1'),
        [, start] = /\nstartxref\n(\d+)\n%%EOF\n$/.exec(text),
        [table, count] = /^xref\n0 (\d+)\n(?:\d{10} \d{5} [fn] \n)+trailer\n/.exec(text.slice(+start)),
        offsets = [...table.matchAll(/^(\d{10}) \d{5} n /gm)].map((m) => +m[1]);
    expect(offsets).toHaveLength(+count - 1);
    const objects = offsets.map((at, i) => {
        const object = text.slice(at, offsets[i + 1] ?? +start);
        expect(object.startsWith(`${i + 1} 0 obj\n`) && object.endsWith('\nendobj\n'), `object ${i + 1}`).toBe(true);
        const [head, length] = /^.*\n<< \/Length (\d+) >>\nstream\n/.exec(object) ?? [];
        if (head) expect(object.slice(head.length + +length)).toBe('\nendstream\nendobj\n');
        return object;
    });
    const [info, title] = /\/Title \(((?:\\.|[^\\()])*)\) \/Producer/.exec(objects.at(-1));
    return {
        title: title.replace(/\\([0-7]{3}|.)/g, (_, c) => (c[1] ? String.fromCharCode(Number.parseInt(c, 8)) : c)),
        drawing: objects.join('').replace(info, ''),
    };
}

// Limitation: pdf-title-loses-letters
test('every export is whole and holds the whole model, whatever its groups are called', async ({ app, page }) => {
    await openNamed(app);
    await K.loadKernel();
    const step = await readStep((await app.download('step')).bytes);
    if (step.ok === false) throw new Error(`The kernel cannot read the STEP file: ${step.error.message}`);
    const solids = step.bodies.flatMap(({ model }) => {
        const q = K.query(model);
        return q.bodies().map((b) => ({ closed: b.closed, volume: q.massProperties({ faceIds: b.faceIds }).volume }));
    });
    expect(
        solids.map((s) => [s.closed, (s.volume / FT ** 3).toFixed(6)]),
        'the box of every group',
    ).toEqual(NAMES.map(() => [true, '8.000000']));

    const stl = (await app.download('stl')).bytes.toString('latin1'),
        point = '(?: -?[\\d.]+){3}\\n',
        facet = `facet normal${point}outer loop\\n(?:vertex${point}){3}endloop\\nendfacet\\n`;
    expect(stl).toMatch(new RegExp(`^solid plumbline\\n(?:${facet})+endsolid plumbline$`));
    expect(stl.match(/^facet/gm), 'twelve triangles for each box').toHaveLength(12 * NAMES.length);

    let plain;
    for (const [i, name] of NAMES.entries()) {
        await page.locator('#outline button').nth(i).click();
        const { title, drawing } = readPdf((await app.download('pdf')).bytes);
        plain ??= drawing;
        expect(drawing === plain, `the drawing of ${JSON.stringify(name)} is that of ${PLAIN}`).toBe(true);
        // A known loss: the kernel's paperPdf writes a question mark for each of these characters that is not ASCII.
        expect(title).toBe(name.replace(/\P{ASCII}/gu, '?'));
    }
});
