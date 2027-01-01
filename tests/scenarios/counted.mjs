// What the pages of a scenario ran of the application, for the coverage report (D005). Only Chromium counts it.
import { noting } from '../../build/coverage.mjs';

/** @typedef {() => Promise<void>} Take Takes what a page ran since the last time */

/**
 * Starts to count in a new page.
 * @returns {Promise<Take>}
 */
async function countIn(page, coverage, root) {
    const session = await page.context().newCDPSession(page);
    await session.send('Profiler.enable');
    await session.send('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
    return async () => {
        if (page.isClosed()) return;
        const { result } = await session.send('Profiler.takePreciseCoverage');
        for (const script of result) if (script.url.startsWith('http')) coverage.addServed(script, root);
    };
}

/** The browser forgets the scripts of a page that is left, and what it counted in them. So this takes the counts before. */
function takeBeforeLeaving(page, /** @type {Take} */ take) {
    for (const name of ['goto', 'reload']) {
        const leave = page[name].bind(page);
        page[name] = async (...args) => {
            await noting(take);
            return leave(...args);
        };
    }
}

/**
 * Counts in every page that the context opens from now on. The answer takes the counts of those that are still open.
 * @param {import('@playwright/test').BrowserContext} context
 * @param {import('../../build/coverage.mjs').Coverage} coverage
 * @param {string} root The folder that is served
 */
export function countPages(context, coverage, root) {
    const counts = /** @type {Take[]} */ ([]),
        newPage = context.newPage.bind(context);
    context.newPage = async () => {
        const page = await newPage();
        await noting(async () => {
            const take = await countIn(page, coverage, root);
            takeBeforeLeaving(page, take);
            counts.push(take);
        });
        return page;
    };
    return async () => {
        for (const take of counts) await noting(take);
    };
}
