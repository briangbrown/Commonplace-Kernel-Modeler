// The counts behind the coverage report (D005) in a real page. tests/coverage.test.mjs tests the report itself.
import path from 'node:path';
import { Coverage, partsIn, report, sources } from '../../build/coverage.mjs';
import { App, expect, started, test } from './app.mjs';
import { countPages } from './counted.mjs';

test('what a page ran before it was opened again is in the report', async ({ browser, address, root }, info) => {
    // a context of its own, because the fixture may be counting in the other one
    const context = await browser.newContext(),
        // the site can be that of a copy, with its own sources beside it: tests/defects/run.mjs tests copies
        project = path.dirname(root),
        coverage = new Coverage('browser', project),
        finish = countPages(context, coverage, root),
        page = await context.newPage();
    const app = new App(page, address);
    await app.open();
    await app.rectangle(4, 4);
    await page.reload();
    await started(page);
    await app.halfCylinder(2, 3);
    await app.open();
    await finish();
    await context.close();
    coverage.write(info.outputPath('noted'));
    const never = report(partsIn(info.outputPath('noted')), sources(project)).split('Functions that never ran')[1];
    expect(never).toContain('`boolean`'); // nothing did that
    for (const name of ['rectangle', 'arc']) expect(never).not.toContain(`\`${name}\``);
});
