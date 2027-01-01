// Makes a failing sequence as short as it gets: leaves out steps as long as the same failure stays (D005).

/** The same failure: the same check failed after the same kind of step. */
const same = (a, b) => a?.check === b.check && a.kind === b.kind;

/**
 * `play` answers the failure of a list of steps, or null. It is called no more once `until`, a time in milliseconds
 * since the epoch, is over: then the shortest sequence so far is the answer.
 * @param {any[]} steps
 * @param {import('./play.mjs').Failure} failure
 * @param {(steps: any[]) => Promise<import('./play.mjs').Failure | null>} play
 */
export async function shrink(steps, failure, play, until = Infinity) {
    let best = { steps: steps.slice(0, failure.step + 1), failure };
    const without = async (from, count) => {
        const fewer = best.steps.toSpliced(from, count),
            found = await play(fewer);
        if (!same(found, failure)) return false;
        // what comes after the step that fails now is not needed either
        best = { steps: fewer.slice(0, found.step + 1), failure: found };
        return true;
    };
    // halves first, then ever smaller parts, and single steps until none can go
    for (let size = Math.ceil(best.steps.length / 2); size; ) {
        let shorter = false;
        for (let from = best.steps.length - size; from > -size && Date.now() < until; from -= size) {
            if (await without(Math.max(0, from), size)) shorter = true;
        }
        if (Date.now() >= until) break;
        if (!shorter || size > 1) size = size > 1 ? Math.ceil(size / 2) : 0;
    }
    return best;
}
