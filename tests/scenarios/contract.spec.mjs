// The cases of the kernel contract (D003) in the browser itself. tests/contract.test.mjs runs the same in Node.
import { cases } from '../contract/index.mjs';
import { expect, test } from './app.mjs';
import path from 'node:path';

test('the kernel does in this browser all that Plumbline relies on', async ({ page, address }) => {
    await page.route('**/contract/*.mjs', (route) =>
        route.fulfill({
            path: path.join(import.meta.dirname, '..', new URL(route.request().url()).pathname),
            contentType: 'text/javascript',
        }),
    );
    await page.goto(`${address}404.html`); // a page without the application, which would share the kernel's state
    const results = await page.evaluate(
        async (addresses) => {
            const [{ cases }, kernel] = await Promise.all(addresses.map((a) => import(a)));
            await kernel.K.loadKernel();
            const results = [];
            // in order and one at a time, as tests/contract/index.mjs asks
            for (const { name, run } of cases)
                results.push([
                    name,
                    await Promise.resolve()
                        .then(() => run(kernel))
                        .then(
                            () => 'held',
                            (e) => String(e?.message ?? e),
                        ),
                ]);
            return results;
        },
        ['contract/index.mjs', 'vendor.js'].map((name) => address + name),
    );
    expect(results.filter(([, result]) => result !== 'held')).toEqual([]);
    expect(results.map(([name]) => name)).toEqual(cases.map(({ name }) => name));
});
