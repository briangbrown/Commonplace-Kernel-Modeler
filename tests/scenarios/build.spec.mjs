// The stamp of a build: the release, commit and kernel that the page and its files name (D006).
import { buildSite } from '../built-site.mjs';
import { expect, test as base } from './app.mjs';

const test = base.extend({
    site: [async ({}, use) => { const site = buildSite(); await use(site); site.remove(); }, { scope: 'worker' }],
    root: [async ({ site }, use) => use(site.dist), { scope: 'worker' }],
});

test('a built page and the files it saves name its release, commit and kernel', async ({ app, page, site }) => {
    await app.open();
    await app.box(4, 3, 2);
    const stamp = await page.evaluate(() => { const e = document.querySelector('#build'); return { text: e.textContent, ...e.dataset }; });
    expect(stamp).toMatchObject({ commit: site.commit, text: `Version ${stamp.release} (${site.commit.slice(0, 7)}), kernel ${stamp.kernel}` });
    await expect(page.locator('#build'), 'in sight, without scrolling').toBeInViewport({ ratio: 1 });

    const file = await app.download('save');
    const { generator } = JSON.parse(file.bytes);
    expect(generator).toEqual({ product: 'plumbline', release: stamp.release, commit: stamp.commit, kernel: stamp.kernel });
    await app.command('new');
    await app.openFile(file.path);
    expect((await app.model()).volume, 'the file with its stamp opens again').toBeCloseTo(24, 2);
});
