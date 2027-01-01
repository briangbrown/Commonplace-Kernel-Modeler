// The runner (docs/designs/D008-security-privacy.md): it tries an outside document in a worker, which can be stopped,
// before the page loads it. So a document that never comes to an end costs the user a click, and not the tab.
// This first one tries the geometry and its display, the last of the reader's six stages. The others, and the interface
// that Node shares, come with D008-7.

/** Seconds without a sign of progress after which a document is given up. */
export const PATIENCE = 30;
const stopped = (code) => ({
    ok: false,
    error: { code: `runner.${code}`, kind: 'unavailable', data: {} },
    notices: [],
});

/**
 * Tries the definitions of a document, given as the kernel's records, one after another.
 * `onDefinition` gets what was found in each, { problems } or { error }; after an error comes no other.
 * `onSecond` is called every second with how many are done. Resolves to { ok: true } after the last, or to
 * a refusal: runner.canceled when `signal` ended it, runner.silent after `patience` seconds without progress,
 * runner.failed when the worker broke down over the document, and runner.unavailable when no worker could begin.
 * The worker is gone then, whatever it was doing.
 * @param {object[]} definitions
 * @param {{ signal: AbortSignal, patience?: number, onDefinition: (found: object) => void, onSecond: (done: number) => void }} options
 */
export function tryOut(definitions, { signal, patience = PATIENCE, onDefinition, onSecond }) {
    return new Promise((answer) => {
        let worker,
            begun = false,
            done = 0,
            quiet = 0; // seconds since the last message, counted one by one: a computer that slept has not been waiting
        const end = (result) => {
            clearInterval(clock);
            worker?.terminate();
            answer(result);
        };
        const clock = setInterval(() => {
            if (++quiet >= patience) end(stopped(begun ? 'silent' : 'unavailable'));
            else onSecond(done);
        }, 1000);
        signal.addEventListener('abort', () => end(stopped('canceled')));
        try {
            // the address on the site, as seen from app.js, which holds this code there; `_headers` has a rule for it
            worker = new Worker(new URL('./hosts/browser/runner-worker.js', import.meta.url), { type: 'module' });
        } catch {
            end(stopped('unavailable'));
            return;
        }
        worker.onerror = (e) => {
            e.preventDefault(); // it is told as a refusal
            end(stopped(begun ? 'failed' : 'unavailable'));
        };
        worker.onmessage = ({ data }) => {
            quiet = 0;
            if (data === 'ready') {
                begun = true;
                worker.postMessage(definitions);
            } else if (data !== 'loaded') {
                onDefinition(data);
                if (++done === definitions.length || data.error) end({ ok: true });
            }
        };
    });
}
