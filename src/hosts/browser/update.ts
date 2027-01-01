// Asks the site which build it has now (docs/designs/D006-release-delivery.md, "File names, caching and updates").
// app.js compares the answer with the build of the page, and offers the other one.

/**
 * The shortest time between two requests when the page gets the focus again, in milliseconds: 10 minutes. A tab can get the
 * focus several times in a minute, and a release comes once in days. So a day of work costs a few small requests, and who
 * comes back to an old tab hears of a repair soon. Nothing hangs on it: an old page goes on with the files of its own build.
 */
export const PAUSE = 10 * 60_000;

/** How long an answer may take, in milliseconds. Who chose to reload waits for it. */
const PATIENCE = 10_000;

/**
 * The commit of the build that the site has now, or null when nobody can say: without a network, on a copy without the
 * list, from a build without a history, or when the answer takes too long. The answer is text from outside. It is compared, and nothing else.
 */
export async function servedCommit(): Promise<string | null> {
    const stop = new AbortController(),
        timer = setTimeout(() => stop.abort(), PATIENCE);
    try {
        const response = await fetch('./build.json', { cache: 'no-store', signal: stop.signal }),
            { product, commit } = await response.json();
        const known = product === 'plumbline' && typeof commit === 'string' && commit !== 'unknown';
        return response.ok && known ? commit : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
