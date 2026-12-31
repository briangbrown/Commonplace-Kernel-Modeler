// The upgrade gate (ADR-0019, docs/designs/D003-kernel-boundary.md): what differs between the kernel that is
// installed and what this repository says about it. Each function answers with sentences, one per difference.

/** The command that stores the kernel's names and refusal codes as they are now. */
export const UPDATE = 'npm run contract:update';

const EXACT = /^\d+\.\d+\.\d+(-[\w.-]+)?$/;

/**
 * All kernel packages have one exact version, wherever it is written.
 * `places` is [{ where, packages, versions }]: the packages a place must name, and what it says as [package, version].
 */
export function versionProblems(places) {
    const all = places.flatMap(({ where, versions }) => versions.map(([name, version]) => ({ where, name, version })));
    const first = all.find((v) => EXACT.test(v.version));
    const problems = [];
    for (const { where, packages, versions } of places)
        for (const name of packages)
            if (!versions.some(([n]) => n === name)) problems.push(`${where} does not name ${name}.`);
    for (const { where, name, version } of all) {
        if (!EXACT.test(version))
            problems.push(`${where} has ${name} at "${version}", which is not one exact version.`);
        else if (version !== first.version)
            problems.push(
                `${where} has ${name} at ${version}, but ${first.where} has ${first.name} at ${first.version}.`,
            );
    }
    return [...new Set(problems)];
}

/**
 * What came and what went between two lists of names, each { entry: [name] }, with null for an entry that cannot be loaded.
 * `used` holds the names Plumbline uses, in the same form, and `failed` the reason for each entry that cannot be loaded.
 */
export function nameChanges(stored, current, used, failed = {}) {
    const broken = [],
        other = [];
    for (const entry of new Set([...Object.keys(stored), ...Object.keys(current)])) {
        const had = stored[entry] ?? [],
            has = current[entry] ?? [];
        if (current[entry] === null && stored[entry] !== null)
            broken.push(`${entry} cannot be loaded: ${failed[entry]}`);
        for (const name of had.filter((n) => !has.includes(n))) {
            if (used[entry]?.includes(name))
                broken.push(`${entry} no longer has ${name}, and Plumbline uses it: change that code.`);
            else other.push(`${entry} no longer has ${name}. Plumbline does not use it.`);
        }
        for (const name of has.filter((n) => !had.includes(n))) other.push(`${entry} now has ${name}.`);
    }
    return [...broken, ...other];
}
