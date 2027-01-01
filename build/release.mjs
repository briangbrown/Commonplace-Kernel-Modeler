// The release check, and the move of the live site (D006, ADR-0013). docs/runbooks/releasing.md is the procedure.
//   node build/release.mjs release v0.1.0     checks a new release. Without the tag, it checks the commit that is checked out.
//   node build/release.mjs rollback v0.1.0    checks the way back to an earlier release, or forward again to the newest
// It reads the tags, `origin/main` and `origin/release` as they were last fetched.
// .github/workflows/release.yml adds `--move`, which moves the live site when nothing is wrong, and `--notes <file>`.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIRST = '0.1.0',
    MAIN = 'refs/remotes/origin/main',
    LIVE = 'refs/remotes/origin/release';
const NUMBER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const REPOSITORY = 'https://github.com/briangbrown/Commonplace-Kernel-Modeler';

// ---- Versions

const parts = (version) => version.split('.').map(Number);
/** Less than 0 when `a` comes before `b`. Both are versions of three numbers. */
export function compare(a, b) {
    const [x, y] = [parts(a), parts(b)],
        i = x.findIndex((n, k) => n !== y[k]);
    return i < 0 ? 0 : x[i] - y[i];
}
const minorOf = (version) => version.split('.').slice(0, 2).join('.');
/** The version of a tag such as v0.1.0. Nothing else uses a tag or an input before this has looked at its form. */
export function versionOf(tag) {
    const version = /^v(.+)$/.exec(tag ?? '')?.[1] ?? '';
    if (!NUMBER.test(version)) throw new Error(`${JSON.stringify(tag)} is not the tag of a release, such as v0.1.0`);
    return version;
}
/** The versions that may follow `newest`, or the first. A number whose tag is `taken` is used up: a tag never moves. */
export function following(newest, taken) {
    const [major, minor, patch] = newest ? parts(newest) : [];
    const next = newest ? [`${major}.${minor}.${patch + 1}`, `${major}.${minor + 1}.0`, `${major + 1}.0.0`] : [FIRST];
    return next.map((version) => {
        let [x, y, z] = parts(version);
        while (taken.has(`${x}.${y}.${z}`)) z++;
        return `${x}.${y}.${z}`;
    });
}

// ---- The changelog

const isDate = (text) => !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);
/** One section of a release, and what is wrong with it. CHANGELOG.md says at its top how it is written. */
function readRelease(heading, body) {
    const [, version, date] = /^(\S+) \((\d{4}-\d\d-\d\d)\)$/.exec(heading) ?? [],
        rollback = /(?:^|\n)Rollback: (safe|barrier)$/.exec(body)?.[1],
        opening = body.split(/^(?:#|Rollback:)/m)[0].trim(),
        faults = [];
    if (!version || !NUMBER.test(version) || !isDate(date))
        faults.push(`the heading "${heading}" must be like "0.1.0 (2027-01-31)"`);
    if (!opening) faults.push('it must open with a few sentences for the people who use Plumbline');
    if (!rollback) faults.push('its last line must be "Rollback: safe" or "Rollback: barrier"');
    return { version: version ?? heading.split(' ')[0], date, rollback, text: body, faults };
}
/** The releases in a changelog, by version, and the text below "Unreleased". */
export function readChangelog(text) {
    const releases = new Map(),
        [, ...sections] = text.split(/^## /m);
    let unreleased = '';
    for (const section of sections) {
        const end = section.indexOf('\n'),
            heading = section.slice(0, end < 0 ? undefined : end).trim(),
            body = end < 0 ? '' : section.slice(end).trim();
        if (heading === 'Unreleased') unreleased = body;
        else if (/^\d/.test(heading)) {
            const release = readRelease(heading, body);
            if (releases.has(release.version)) release.faults.push('it is there twice');
            releases.set(release.version, release);
        }
    }
    return { unreleased, releases };
}

/** The notes of a release. They stand at another address than CHANGELOG.md, so its links lead to the documents of that release. */
const notesOf = (section, version) => section?.text.replace(/\]\((?![a-z]+:|#)/g, `](${REPOSITORY}/blob/v${version}/`);

// ---- Addresses of earlier versions

/**
 * The pair of lines that opens an earlier version at the address of its branch, in which the host writes a dot as a hyphen.
 * repository() asks every old tag for them too: if the site moves, the releases made until then must be asked for the old ones.
 */
export function redirectsTo(branch) {
    const origin = `https://${branch.replaceAll('.', '-')}.cpk-model.pages.dev`;
    return [`/${branch} ${origin}/ 302`, `/${branch}/* ${origin}/:splat 302`];
}

// ---- The repository

/** What Git knows in the folder `cwd`. No shell reads the arguments. */
function repository(cwd) {
    const git = (...args) =>
        execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 26 });
    const ask = (...args) => {
        try {
            return git(...args).trimEnd();
        } catch {
            return null;
        }
    };
    const commitOf = (ref) => ask('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
    const show = (commit, file) => ask('show', `${commit}:${file}`) ?? '';
    const packageVersion = (commit) => {
        try {
            return JSON.parse(show(commit, 'package.json')).version;
        } catch {
            return undefined; // a tag on a broken commit can never be removed, so it must not stop the releases after it
        }
    };
    const isBefore = (older, newer) => ask('merge-base', '--is-ancestor', older, newer) !== null;
    const main = commitOf(MAIN),
        live = commitOf(LIVE);
    if (!main || !live) throw new Error('origin/main or origin/release is missing: run git fetch origin first');

    const tagged = ask('tag', '--list', 'v*')
        .split('\n')
        .filter((tag) => NUMBER.test(tag.slice(1)) && commitOf(`refs/tags/${tag}`))
        .map((tag) => tag.slice(1))
        .sort(compare);
    const repo = {
        ...{ commitOf, show, packageVersion, isBefore, main, live },
        ...{ taken: new Set(tagged), released: new Map(), refused: new Map() },
    };
    // A tag is a release only when the release check has nothing against it, after the releases before it. Any other, such
    // as a slip of the pen or one that failed its check, was never live and only uses up its number.
    for (const version of tagged) {
        const commit = commitOf(`refs/tags/v${version}`),
            faults = releaseFaults(repo, version, commit, [...repo.released.keys()]);
        if (faults.length) repo.refused.set(version, faults);
        else repo.released.set(version, commit);
    }
    const versions = [...repo.released.keys()];
    return { ...repo, versions, liveVersion: versions.find((v) => repo.released.get(v) === live) ?? null };
}

// ---- The rules

/** What the changelog of a commit lacks for the release `version`, which follows `newest`. */
function changelogFaults({ unreleased, releases }, version, newest) {
    const section = releases.get(version);
    if (!section) return [`CHANGELOG.md has no section "${version} (<date>)"`];
    const faults = [...section.faults];
    // D006: rolling back within a minor release is safe, and what is written to files or storage changes only with a minor one.
    // A minor release does not always end in 0: the tag of that number may have failed.
    if (section.rollback === 'barrier' && newest && minorOf(version) === minorOf(newest))
        faults.push('a patch cannot be a barrier, so this is a minor release');
    if (unreleased) faults.push('there is still text below Unreleased, which belongs to this release');
    return faults.map((fault) => `CHANGELOG.md, ${version}: ${fault}`);
}

/** The number must follow, and the commit must come after everything that was released. */
function orderFaults(repo, version, commit, newest) {
    const faults = [],
        others = new Set([...repo.taken].filter((v) => v !== version)),
        next = following(newest, others);
    if (!next.includes(version))
        faults.push(`${version} does not follow ${newest ?? 'the original'}: the next is ${next.join(', or ')}`);
    if (newest && !repo.isBefore(repo.released.get(newest), commit))
        faults.push(`the commit ${commit} does not come after release ${newest} on main`);
    return faults;
}

/** The minor releases among `earlier` that are another one than that of `version`. Each has an address of its own. */
const otherMinors = (earlier, version) =>
    [...new Set(earlier.map(minorOf))].filter((minor) => minor !== minorOf(version));

/** What speaks against `commit` as the release `version` after those of `earlier`, whatever is live. */
function releaseFaults(repo, version, commit, earlier) {
    const named = repo.packageVersion(commit),
        newest = earlier.at(-1),
        redirects = repo.show(commit, '_redirects').split(/\r?\n/),
        faults = [];
    if (!repo.isBefore(commit, repo.main)) faults.push(`the commit ${commit} is not on main`);
    if (named !== version) faults.push(`package.json says ${named}, not ${version}`);
    faults.push(...changelogFaults(readChangelog(repo.show(commit, 'CHANGELOG.md')), version, newest));
    faults.push(...orderFaults(repo, version, commit, newest));
    for (const line of ['v0', ...otherMinors(earlier, version).map((minor) => `v${minor}`)].flatMap(redirectsTo))
        if (!redirects.includes(line)) faults.push(`_redirects lacks the line: ${line}`);
    return faults;
}

/** What speaks against `commit` as the next live release `version`, which earlier minor releases get an address, and the notes. */
function checkRelease(repo, version, commit) {
    const earlier = repo.versions.filter((v) => v !== version),
        faults = releaseFaults(repo, version, commit, earlier),
        keep = [];
    if (!repo.isBefore(repo.live, commit)) faults.push(`the commit ${commit} does not come after what is live on main`);

    // What was live is the last release of its minor: a later tag may have failed, or been rolled back from.
    const lastOf = (minor) =>
        repo.liveVersion && minorOf(repo.liveVersion) === minor
            ? repo.live
            : repo.released.get(earlier.findLast((v) => minorOf(v) === minor));
    for (const minor of otherMinors(earlier, version)) {
        const branch = `v${minor}`,
            found = repo.commitOf(`refs/remotes/origin/${branch}`);
        if (!found) keep.push({ branch, commit: lastOf(minor) });
        else if (!earlier.some((v) => minorOf(v) === minor && repo.released.get(v) === found))
            faults.push(
                `the branch ${branch}, which /${branch}/ opens, is at ${found}, and that is no release of ${minor}`,
            );
    }
    const section = readChangelog(repo.show(commit, 'CHANGELOG.md')).releases.get(version);
    return { faults, keep, notes: notesOf(section, version) };
}

/** What speaks against going back to the release `version`: a release on the way whose files or storage it could not open. */
function checkWayBack(repo, version) {
    // main has the newest word on each release: one that turned out to be a barrier is corrected there
    const { releases } = readChangelog(repo.show(repo.main, 'CHANGELOG.md'));
    const passed = [...new Set([...repo.versions, ...releases.keys()])].filter(
        (v) => NUMBER.test(v) && compare(v, version) > 0 && compare(v, repo.liveVersion) <= 0,
    );
    return passed.sort(compare).flatMap((v) => {
        const rollback = releases.get(v)?.rollback;
        if (rollback === 'safe') return [];
        return [rollback ? `${v} is a barrier` : `CHANGELOG.md on main has no rollback line for ${v}`];
    });
}

/**
 * Checks a move of the live site to the release that `tag` names. `mode` is `release` for a new one, and `rollback` for
 * one that was made before. Answers with every fault, and with the plan: what is live, what will be, what to keep.
 */
export function check(mode, tag, cwd = '.') {
    const version = versionOf(tag),
        repo = repository(cwd),
        tagged = repo.commitOf(`refs/tags/${tag}`);
    if (mode !== 'release' && mode !== 'rollback') throw new Error(`"${mode}" is neither release nor rollback`);
    const plan = { version, live: repo.live, liveVersion: repo.liveVersion, keep: [], notes: undefined };
    if (mode === 'release') {
        const commit = tagged ?? repo.commitOf('HEAD');
        return { ...plan, ...checkRelease(repo, version, commit), commit, tagged: tagged !== null };
    }
    const commit = repo.released.get(version);
    if (!commit) {
        const why = repo.refused.get(version) ?? ['there is no such tag'];
        throw new Error([`${tag} is not the tag of a release on main:`, ...why].join('\n- '));
    }
    if (!repo.liveVersion)
        throw new Error(`what is live, ${repo.live}, is not a release, so nothing leads back from it`);
    // after a rollback, the newest release is a way forward, with the rules of a release
    if (compare(version, repo.liveVersion) > 0)
        return { ...plan, ...checkRelease(repo, version, commit), commit, tagged: true };
    return { ...plan, commit, tagged: true, faults: checkWayBack(repo, version) };
}

/** Keeps the replaced release at its address, then moves the live site. Both fail if someone else was faster. */
export function move({ live, commit, keep }, cwd = '.') {
    const push = (ref, from, to) => {
        const args = ['push', `--force-with-lease=${ref}:${from}`, 'origin', `${to}:${ref}`];
        try {
            execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        } catch (error) {
            throw new Error(
                `${error.stderr}\nThe push was refused, and ${ref} is where it was. When nothing but a missing right of this `
                    + `workflow is the reason, the owner runs it: git ${args.join(' ')}`,
            );
        }
    };
    for (const kept of keep) push(`refs/heads/${kept.branch}`, '', kept.commit); // '' demands that the branch does not exist
    push('refs/heads/release', live, commit);
}

// ---- The command

function main([mode, tag, ...options]) {
    const plan = check(mode, tag),
        { version, commit, liveVersion, live, keep, faults } = plan;
    if (faults.length) throw new Error([`${tag} cannot go live:`, ...faults].join('\n- '));
    console.log(`${tag} can go live: commit ${commit}${plan.tagged ? '' : ', which has no tag yet'}.`);
    console.log(`Live now: ${liveVersion ? `v${liveVersion}` : 'no numbered release'}, commit ${live}.`);
    for (const kept of keep) console.log(`To be kept at /${kept.branch}/: commit ${kept.commit}.`);
    const notes = options.indexOf('--notes');
    if (notes >= 0) fs.writeFileSync(options[notes + 1], `${plan.notes ?? ''}\n`);
    if (!options.includes('--move')) return;
    if (!plan.tagged) throw new Error(`${tag} is not there yet. Only a tagged commit goes live`);
    move(plan);
    console.log(`The branch release is at v${version}. The host builds it now.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
    try {
        main(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
