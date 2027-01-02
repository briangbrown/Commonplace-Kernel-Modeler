// After an update of the site no page is made of two builds, and an open one goes on until its user reloads it (D006).
// Two builds are made here of the sources beside the site, and served in turn at one address. Every script, style and
// library of each says which build it is of. Nothing of the one is left when the other is there.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from '../../build/serve.mjs';
import { frozen } from '../fixtures/index.mjs';
import { App, test as base, expect, started } from './app.mjs';
import { storeBox } from './stored.mjs';

const LEFT_OUT = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'out', 'test-results', 'tests']);
const SCRIPTS = ['app', 'boot', 'kernel', 'three', 'zod'];
const mark = (build, name) => `\n(globalThis.parts ??= []).push('${build} ${name}');\n`;

/** Makes the build that is called `build`, a letter, of the sources in `home`. */
function make(build, home, folder) {
    for (const name of fs.readdirSync(home))
        if (!LEFT_OUT.has(name)) fs.cpSync(path.join(home, name), path.join(folder, name), { recursive: true });
    // files of its own, because each gets a mark below. In a copy that tests/defects/run.mjs makes, they are links to the real
    // ones, and cpSync() keeps the links in a folder, also when it is asked not to.
    fs.mkdirSync(path.join(folder, 'out'));
    for (const name of fs.readdirSync(path.join(home, 'out')))
        fs.copyFileSync(path.join(home, 'out', name), path.join(folder, 'out', name));
    fs.symlinkSync(path.join(home, 'node_modules'), path.join(folder, 'node_modules'), 'junction');
    const scripts = ['out/*.js', 'src/app.*', 'src/hosts/browser/{boot,runner-worker}.*'];
    for (const file of fs.globSync(scripts, { cwd: folder }))
        fs.appendFileSync(path.join(folder, file), mark(build, path.basename(file).split('.')[0]));
    fs.appendFileSync(path.join(folder, 'app.css'), `:root { --build: ${build}; }\n`);
    // the folder has no history, and the build takes the commit from this variable then
    const env = { ...process.env, CF_PAGES_COMMIT_SHA: build.repeat(40) };
    execFileSync(process.execPath, ['build/site.mjs'], { cwd: folder, env, stdio: ['ignore', 'ignore', 'pipe'] });
}

/** @type {import('@playwright/test').Fixtures<{}, { site: { address: string, deploy: (build: string) => void } }, {}, { root: string } & import('./app.mjs').WorkerArgs>} */
const twoBuilds = {
    site: [
        async ({ root, browserName }, use) => {
            const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'two-builds-')),
                served = path.join(folder, 'served');
            for (const build of ['a', 'b']) make(build, path.dirname(root), path.join(folder, build));
            const deploy = (build) => {
                fs.rmSync(served, { force: true });
                fs.symlinkSync(path.join(folder, build, 'dist'), served, 'junction');
            };
            deploy('a');
            const server = await serve(served, 0, browserName === 'chromium' ? [] : ['cross-origin-opener-policy']);
            await use({ address: `http://127.0.0.1:${server.address().port}/`, deploy });
            server.close();
            server.closeAllConnections();
            fs.rmSync(folder, { recursive: true });
        },
        { scope: 'worker' },
    ],
};
const test = base.extend(twoBuilds).extend({
    address: [({ site }, use) => use(site.address), { scope: 'worker' }],
});

/** The build that the page says it is of, and the build of each part that it runs or shows. */
const madeOf = (page) =>
    page.evaluate(() => ({
        says: /** @type {HTMLElement} */ (document.querySelector('#build')).dataset.commit[0],
        styles: getComputedStyle(document.documentElement).getPropertyValue('--build').trim(),
        scripts: window.parts.sort(),
    }));
const whole = (build) => ({ says: build, styles: build, scripts: SCRIPTS.map((name) => `${build} ${name}`) });

test('a reload after an update, and a new visit, open the new build and no part of the old one', {
    tag: '@core',
}, async ({ page, site }) => {
    site.deploy('a');
    await page.goto(site.address);
    await started(page);
    expect(await madeOf(page)).toEqual(whole('a'));

    site.deploy('b');
    await page.reload();
    await started(page);
    expect(await madeOf(page), 'after a reload').toEqual(whole('b'));

    site.deploy('a');
    await page.goto(site.address);
    await started(page);
    expect(await madeOf(page), 'after another visit, to a site that went back').toEqual(whole('a'));
});

test('Back after an update opens a page that is whole, of the old build or of the new one', { tag: '@core' }, async ({
    page,
    site,
}) => {
    site.deploy('a');
    await page.goto(site.address);
    await started(page);
    await page.goto(`${site.address}404.html`);
    site.deploy('b');
    await page.goBack();
    await started(page);
    const made = await madeOf(page);
    expect(made).toEqual(whole(made.says));
});

test('a tab that stays open over an update goes on with its own build, until the user takes the new one', {
    tag: '@core',
}, async ({ page, site }) => {
    const app = new App(page, site.address); // not the fixture, because browsers report the worker that is gone
    site.deploy('a');
    const box = await storeBox(app),
        file = frozen.find((f) => f.name === 'groups.json'),
        loads = [];
    page.on('load', () => loads.push(page.url()));
    site.deploy('b');
    await app.command('undo');
    await app.command('redo');
    expect(await app.contents(), 'it goes on').toEqual(box);

    // the worker that checks a file is loaded only now, and the one of this build is gone
    const opening = app.openFile(file.path);
    opening.catch(() => {}); // a page that reloads by itself ends it, and the next line says so
    for (const text of ['Update available.', 'could not be checked first.'])
        await expect(page.locator('#notices')).toContainText(text);
    expect(await app.notices()).toEqual([
        expect.stringMatching(/^This file could not be checked first\./),
        'Update available. Reload the page to use it. Undo cannot go back past a reload. [Reload] [Close]',
    ]);
    await page.locator('#notices').getByRole('button', { name: 'Open it all the same' }).click();
    await opening;
    const opened = await app.contents();
    expect((await app.model()).groups).toHaveLength(file.placed);
    await app.idle();
    expect([loads, await madeOf(page)], 'nobody has reloaded it').toEqual([[], whole('a')]);

    const loaded = page.waitForEvent('load');
    await page.locator('#notices').getByRole('button', { name: 'Reload' }).click();
    await loaded;
    await started(page);
    expect(await madeOf(page)).toEqual(whole('b'));
    expect(await app.contents(), 'with the model that was open').toEqual({
        ...opened,
        generator: { ...opened.generator, commit: 'b'.repeat(40) },
    });
    expect(loads).toHaveLength(1);
    expect(await page.evaluate(() => plumbline.errors())).toEqual([]);
});
