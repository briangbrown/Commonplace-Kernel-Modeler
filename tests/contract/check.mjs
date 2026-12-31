// Assertions for the contract cases. A page runs the cases too, so nothing here comes from Node.

const show = (value) => JSON.stringify(value) ?? String(value);
/** Two texts as a message quotes them: from just before they part, and not a whole model long. */
function quote(actual, expected) {
    let at = 0;
    while (at < actual.length && actual[at] === expected[at]) at++;
    const from = actual.length > 200 ? Math.max(0, at - 40) : 0;
    const cut = (s) => `${from ? '…' : ''}${s.slice(from, from + 200)}${s.length > from + 200 ? '…' : ''}`;
    return `got ${cut(actual)}, expected ${cut(expected)}`;
}

export function ok(value, what) {
    if (!value) throw new Error(what);
}

/** Equal as JSON, so lists and small records compare by value. */
export function equal(actual, expected, what) {
    if (show(actual) !== show(expected)) throw new Error(`${what}: ${quote(show(actual), show(expected))}`);
}

/** Numbers, or lists of them, equal within a distance. The default is a nanometer. */
export function near(actual, expected, what, within = 1e-9) {
    const a = [actual].flat(2),
        b = [expected].flat(2);
    if (a.length !== b.length || !a.every((v, i) => typeof v === 'number' && Math.abs(v - b[i]) <= within))
        throw new Error(`${what}: ${quote(show(actual), show(expected))}`);
}

/** The result of a verb that must succeed. */
export function accepted(result, what) {
    if (!result.ok) throw new Error(`${what} was refused with ${result.error?.code}: ${result.error?.message}`);
    return result;
}

/** The error of a verb that must be refused with this code. */
export function refused(result, code, what) {
    if (result.ok) throw new Error(`${what} was accepted, expected a refusal with ${code}`);
    equal(result.error.code, code, `the code that refuses ${what}`);
    ok(result.error.message, `${what} was refused without a sentence to show`);
    return result.error;
}
