// The site as it is deployed: the stamp of its build, and what the page shows when a part of it is missing (D006).
import fs from 'node:fs';
import path from 'node:path';
import { addressOf, expect, started, test } from './app.mjs';

test('the page and the files it saves name the release, commit and kernel of the build', async ({
    app,
    page,
    root,
}) => {
    const { files, ...build } = JSON.parse(fs.readFileSync(path.join(root, 'build.json'), 'utf8'));
    await app.open();
    await app.box(4, 3, 2);
    await expect(page.locator('#build')).toHaveText(
        `Version ${build.release} (${build.commit.replace(/^(.{7})[0-9a-f]{33}/, '$1')}), kernel ${build.kernel}`,
    );
    await expect(page.locator('#build'), 'in sight, without scrolling').toBeInViewport({ ratio: 1 });

    const file = await app.download('save');
    expect(JSON.parse(file.bytes).generator).toEqual(build);
    await app.command('new');
    await app.openFile(file.path);
    expect((await app.model()).volume, 'the file with its stamp opens again').toBeCloseTo(24, 2);
});

/** What the page shows in place of the drawing area when it could not start. */
const failure = (page) =>
    page.getByRole('alert').filter({ has: page.getByRole('heading', { name: 'Plumbline could not start' }) });

test('a bundle that lacks an export ends in a message, and a reload with the right one brings the model back', async ({
    page,
    address,
}) => {
    await page.goto(address);
    await started(page);
    // beside the sample building, so that the model kept in the browser is not the one a first visit shows
    await page.evaluate(() =>
        plumbline.run('rectangle', {
            corners: [
                [20, 20, 0],
                [24, 20, 0],
                [24, 23, 0],
                [20, 23, 0],
            ],
        }),
    );
    await page.evaluate(() => plumbline.idle());
    const model = await page.evaluate(() => plumbline.read());

    // The next build has other names, as every build with another content: each hash is turned round.
    const turned = (text) => text.replace(/\.[0-9a-f]{12}\./g, (hash) => [...hash].reverse().join(''));
    await page.route('**/*', async (route) => {
        const url = route.request().url(),
            response = await route.fetch({ url: turned(url) }),
            whole = turned(await response.text()),
            body = whole.replace(' as LineMaterial,', ' as LineMaterial2,');
        if (url.includes('/three.')) expect(body, 'the file has lost an export').not.toBe(whole);
        await route.fulfill({ response, body });
    });
    await page.goto(address);
    await expect(failure(page)).toBeVisible();
    await expect(failure(page), 'with what a problem report needs').toContainText(
        /start\.load-failed\. Version \d+\.\d+\.\d+ .*'LineMaterial'/,
    );
    await expect(failure(page)).toContainText('The model kept in this browser is unchanged.');

    await page.unroute('**/*');
    await expect(page.getByRole('button', { name: 'Reload' }), 'the keyboard is already there').toBeFocused();
    await page.keyboard.press('Enter');
    await started(page);
    expect(await page.evaluate(() => plumbline.read()), 'the same model').toEqual(model);
});

for (const missing of ['app.css', 'app.js', 'kernel.js', 'three.js', 'zod.js'])
    test(`a site without ${missing} says that it could not start`, async ({ page, address }) => {
        await page.route(addressOf(missing), (route) =>
            route.fulfill({ status: 404, contentType: 'text/html', body: 'There is no page at this address' }),
        );
        await page.goto(address);
        await expect(failure(page)).toBeVisible();
    });

// WebKit runs the first script of the page without waiting for the styles.
test('a site whose styles arrive after the first script starts all the same', { tag: '@core' }, async ({
    app,
    page,
}) => {
    const first = page.waitForResponse(addressOf('boot.js'));
    await page.route(addressOf('app.css'), async (route) => {
        await (await first).finished();
        await route.continue();
    });
    await app.open('?sample');
    expect((await app.model()).groups).not.toHaveLength(0);
});

for (const carrier of ['headers', 'page'])
    test(`the security policy in the ${carrier} alone keeps markup from styling, loading and running anything`, async ({
        page,
        address,
        violations,
    }) => {
        await page.route(address, async (route) => {
            const response = await route.fetch(),
                headers = response.headers();
            let body = await response.text();
            if (carrier === 'headers') body = body.replace(/<meta http-equiv=[^>]*>/, '');
            else delete headers['content-security-policy'];
            await route.fulfill({ response, headers, body });
        });
        await page.goto(address);
        await started(page);
        expect(violations, 'the application itself does nothing against it').toEqual([]);

        await page.evaluate(() => {
            const markup = `<p style="color: red">A</p><style>p { color: red }</style><img src="/a.png" onerror="alert(1)">`;
            document.querySelector('#side').insertAdjacentHTML('beforeend', markup);
        });
        await expect
            .poll(() => violations)
            .toEqual(
                expect.arrayContaining([
                    'style-src-attr: inline',
                    'style-src-elem: inline',
                    `img-src: ${address}a.png`,
                    'script-src-attr: inline',
                ]),
            );
        violations.length = 0; // a scenario that leaves one here fails
    });
