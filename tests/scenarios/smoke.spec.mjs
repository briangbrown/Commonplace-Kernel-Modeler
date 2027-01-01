// What the smoke test sees when it starts a deployed page (D006). Its comparison of files and headers is in tests/smoke.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { startFaults } from '../../build/smoke.mjs';
import { addressOf, expect, test } from './app.mjs';

/** What the smoke test says of the site when the host serves `file` with its text changed. */
async function faultsWith({ browser, address, root }, file, change, time) {
    // a context of its own, as in the smoke test: nothing else listens there
    const page = await browser.newPage();
    await page.route(file ? addressOf(file) : address, async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: change(await response.text()) });
    });
    const build = JSON.parse(fs.readFileSync(path.join(root, 'build.json'), 'utf8'));
    // a copy: closing may take a last picture of the page, and in WebKit that adds a style sheet, which the policy refuses
    const faults = [...(await startFaults(page, address, build, time))];
    await page.context().close();
    return faults;
}

test('the smoke test finds nothing wrong with a page that starts', async ({ browser, address, root }) => {
    expect(await faultsWith({ browser, address, root }, '', (text) => text)).toEqual([]);
});

for (const [what, file, change, says] of /** @type {[string, string, (text: string) => string, RegExp][]} */ ([
    [
        'throws an error',
        'app.js',
        (text) => `setTimeout(() => { throw new Error('seeded'); });\n${text}`,
        /an error: seeded/,
    ],
    ['writes an error to the console', 'boot.js', (text) => `console.error('seeded');\n${text}`, /the console: seeded/],
    [
        'asks for a file that is not there',
        'index.html',
        (text) => text.replace('</head>', '<link rel="stylesheet" href="./gone.css"></head>'),
        /a failed request: .*gone\.css/,
    ],
    [
        'breaks the security policy',
        'index.html',
        (text) => text.replace('</head>', '<style>p { color: red }</style></head>'),
        /against the security policy: style-src-elem: inline/,
    ],
    [
        'cannot start',
        'app.js',
        (text) => `throw new Error('seeded');\n${text}`,
        /does not start: Plumbline could not start/,
    ],
    [
        'names another commit',
        'index.html',
        (text) => text.replace(/data-commit="[0-9a-f]{7}/, 'data-commit="0000000'),
        /the page names another commit: 0000000/,
    ],
    [
        'shows another release',
        'index.html',
        (text) => text.replace(/>Version [^ ]+/, '>Version 0.0.9'),
        /does not show \d+\.\d+\.\d+: Version 0\.0\.9/,
    ],
]))
    test(`the smoke test notices a page that ${what}`, async ({ browser, address, root }) => {
        const faults = await faultsWith({ browser, address, root }, file.replace('index.html', ''), change);
        expect(faults.join('\n')).toMatch(says);
    });

test('the smoke test gives up on a page that never starts', async ({ browser, address, root }) => {
    const faults = await faultsWith(
        { browser, address, root },
        'app.js',
        () => 'export const start = () => new Promise(() => {});',
        2_000,
    );
    expect(faults.join('\n')).toMatch(/the page does not start: .*Timeout 2000ms/);
});
