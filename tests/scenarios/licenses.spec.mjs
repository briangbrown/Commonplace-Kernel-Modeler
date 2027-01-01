// The license texts of what Plumbline includes, which the page links to.
import { expect, test } from './app.mjs';

const focused = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
/** The tab that an action opens: its address and text, and whether it can reach the page that opened it. */
async function opened(page, act) {
    const [tab] = await Promise.all([page.context().waitForEvent('page'), act()]);
    await tab.waitForLoadState();
    const found = {
        url: tab.url(),
        text: await tab.evaluate(() => document.body.textContent),
        opener: await tab.evaluate(() => window.opener),
    };
    await tab.close();
    return found;
}

test('licenses: the keyboard reaches the link in a narrow window, and the notices open beside the model', async ({
    app,
    page,
}) => {
    await page.setViewportSize({ width: 600, height: 860 });
    await app.open();
    await app.lines([
        [
            [0, 0, 0],
            [3, 0, 0],
        ],
    ]);
    // backward from the page's last control, as a person with only a keyboard would
    let stops = 0;
    while (stops < 60 && (await focused(page)) !== 'licenses') {
        await page.keyboard.press('Shift+Tab');
        stops++;
    }
    const link = await page.evaluate(() => {
        const e = document.querySelector('#licenses'),
            r = e.getBoundingClientRect();
        return {
            left: r.left,
            right: r.right,
            seen: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e,
        };
    });
    expect(await focused(page), `after ${stops} presses of Shift+Tab`).toBe('licenses');
    expect(
        link.seen && link.left >= 0 && link.right <= 600,
        `the focus brings the link into view: ${JSON.stringify(link)}`,
    ).toBe(true);
    const address = page.url(),
        byKey = await opened(page, () => page.keyboard.press('Enter'));
    expect(byKey, 'Enter opens the notices in a tab that cannot reach this one').toMatchObject({
        url: new URL('./THIRD-PARTY-NOTICES.txt', address).href,
        opener: null,
    });
    expect(byKey.text).toContain('Copyright © 2010-2025 three.js authors');
    const byClick = await opened(page, () => page.click('#licenses'));
    expect(byClick.url, 'a click does too').toBe(byKey.url);
    expect(await focused(page), 'and gives the keys back to the model').toBe('CANVAS');
    expect([page.url(), (await app.model()).edges], 'the page keeps its model').toEqual([address, 1]);
});

test('licenses: Enter applies a typed value, even while the link has the focus', async ({ app, page }) => {
    await app.open();
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([6, 4, 0]);
    const link = page.locator('#licenses');
    await link.evaluate((e) => e.addEventListener('click', () => e.setAttribute('data-clicked', '')));
    await link.focus();
    await app.type(`8',10'`);
    // not by counting the tabs, because a new one is there a little later
    await expect(link, 'no tab opens').not.toHaveAttribute('data-clicked');
    expect((await app.model()).box).toEqual([0, 0, 0, 8, 10, 0].map((v) => expect.closeTo(v, 6)));
});

test('the top bar shows all it holds at 1280 px, a common laptop width, and has room for a wider font', async ({
    app,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await app.open();
    const bar = await page.evaluate(() => {
        const e = document.querySelector('#top');
        return { needs: e.scrollWidth, has: e.clientWidth, spare: e.querySelector('.grow').clientWidth };
    });
    expect(bar.needs).toBeLessThanOrEqual(bar.has);
    expect(bar.spare, 'the text is up to 4% wider on another computer').toBeGreaterThan(30);
});
