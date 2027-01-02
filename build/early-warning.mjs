// Tries our contract suite and our kernel requests on the kernel's newest code, weeks before a release brings it (D003).
//   node build/early-warning.mjs <folder of the kernel> <log of its build>
// The folder is a checkout of the kernel's project after `npm run build:kernel`. With BUILT set to anything but `success`, the
// report says that it could not be built, with the end of the log. It REPLACES the kernel's packages in node_modules/: `npm ci`
// puts them back. It gates nothing, so it succeeds whenever it can make a report, whatever the report says.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { tell } from './issue.mjs';

/** @typedef {{ title: string, message: string }} Failure */
/** @typedef {{ failed: Failure[], passed: number, skipped: string[] }} Outcome */

const root = path.join(import.meta.dirname, '..');
const SCOPE = '@commonplace-technologies/',
    MCP = `${SCOPE}kernel-mcp`;
const FILES = ['tests/contract.test.mjs', 'tests/kernel-requests.test.mjs'];
/** The longest report. It travels in one environment variable of 131,072 bytes, and a character of it takes three at most. */
const LONGEST = 30_000;
/** How much is told of one test, and how much of the log of a build that failed. */
const LINES = 8,
    WIDTH = 300,
    LAST = 30;
/** After how long the tests of a file are stopped: new code may run for ever. They take about 20 seconds. */
const STOP = 5 * 60_000;

/** The tests that fail on every code between two releases, and why that says nothing. */
export const LEFT_OUT = {
    'all kernel packages have one exact version, everywhere it is written':
        "the version on the kernel's main is that of no release",
};

const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/**
 * Puts the built packages in place of the installed ones that our package.json names, with every built one that they need.
 * The server for agents comes too, because two kernel requests are about it, unless it needs a package that is not installed.
 * They are copies, because a linked package looks for the packages it needs beside its real folder.
 * @returns {string[]} The packages that ours need and that are neither built nor installed. Without them nothing can be loaded.
 */
export function place(kernel, project) {
    const at = (name) => path.join(project, 'node_modules', name),
        built = new Map(
            fs
                .globSync('dist-*/package.json', { cwd: kernel })
                .map((file) => [json(path.join(kernel, file)).name, path.join(kernel, path.dirname(file))]),
        );
    const needs = (name) =>
        built.has(name) ? Object.keys(json(path.join(built.get(name), 'package.json')).dependencies ?? {}) : [];
    const withNeeds = (wanted) => {
        const names = new Set(wanted),
            missing = new Set();
        for (const name of names)
            for (const needed of needs(name))
                if (built.has(needed)) names.add(needed);
                else if (!fs.existsSync(at(needed))) missing.add(needed);
        return { names, missing: [...missing] };
    };
    const { dependencies, devDependencies } = json(path.join(project, 'package.json')),
        ours = Object.keys({ ...dependencies, ...devDependencies }).filter((name) => name.startsWith(SCOPE)),
        needed = withNeeds(ours),
        withServer = withNeeds([...ours, MCP]);
    for (const name of built.has(MCP) && !withServer.missing.length ? withServer.names : needed.names) {
        // one that is no longer built goes too, so that the suite misses it
        fs.rmSync(at(name), { recursive: true, force: true });
        if (built.has(name)) fs.cpSync(built.get(name), at(name), { recursive: true });
    }
    return needed.missing;
}

/** A test that failed. A file that broke down has its path as its title, and its error, below a quote of the code, in what it wrote. */
function failure({ name, file, details }, written) {
    const { error } = details,
        message = String(error.cause?.message ?? error.cause ?? error.message);
    if (name !== file) return { title: name, message };
    const from = written.search(/^\w*Error\b.*:/m);
    return {
        title: `${path.relative(root, file)} broke down`,
        message: `${message}\n${written.slice(Math.max(0, from))}`.replaceAll(`${root}/`, ''),
    };
}

/** Runs the two test files. A suite fails only with its tests, so it is not counted. @returns {Promise<Outcome>} */
async function play() {
    const written = {},
        outcome = { failed: [], passed: 0, skipped: [] },
        files = FILES.map((file) => path.join(root, file));
    for await (const { type, data } of run({ files, concurrency: true, timeout: STOP })) {
        if (type === 'test:stderr') written[data.file] = (written[data.file] ?? '') + data.message;
        if (type !== 'test:pass' && type !== 'test:fail') continue;
        if (data.details.type === 'suite') continue;
        if (data.skip) outcome.skipped.push(`${data.name}: ${data.skip}`);
        else if (type === 'test:pass') outcome.passed++;
        else outcome.failed.push(failure(data, written[data.file] ?? ''));
    }
    return outcome;
}

const short = (line) => (line.length > WIDTH ? `${line.slice(0, WIDTH)}...` : line);

/** The first lines of a message. Below a message of its own, an assertion repeats the two values that differ. */
function firstLines(message) {
    const lines = stripVTControlCharacters(message)
        .split('\n')
        .filter((line) => line.trim() && !/^'.*' !== '.*'$/.test(line));
    const shown = lines.slice(0, LINES).map(short);
    if (lines.length > LINES) shown.push(`... and ${lines.length - LINES} more lines`);
    return shown.map((line) => `    ${line}`);
}

/**
 * The failures as paragraphs. What needs no look at each is told together: requests whose row already says that the kernel's
 * project built them, and refusal codes that changed alike.
 * @param {Failure[]} failed
 */
function paragraphs(failed) {
    const answered = [],
        groups = new Map();
    for (const { title, message } of failed) {
        const request = /^(.+) \(Built upstream\)$/.exec(title)?.[1],
            verb = /^refusal codes of (.+)$/.exec(title)?.[1];
        if (request && message.includes('The gap is closed.')) answered.push(request);
        else if (verb) {
            const same = message.replace(` of ${verb}`, ' of each');
            groups.set(same, [...(groups.get(same) ?? []), verb]);
        } else groups.set(`${title}\n${message}`, null);
    }
    const all = [...groups].map(([text, verbs]) => {
        const [title, ...rest] = (verbs ? `refusal codes of ${verbs.join(', ')}\n${text}` : text).split('\n');
        return [title, ...firstLines(rest.join('\n'))].join('\n');
    });
    if (answered.length)
        all.push(
            `Requests that this code answers, as docs/architecture/kernel-requests.md expects: ${answered.join(', ')}.`,
        );
    return all;
}

/** The report, and whether it has something to tell. @param {string} source @param {string} installed @param {Outcome} outcome */
export function report(source, installed, { failed, passed, skipped }) {
    const told = failed.filter(({ title }) => !Object.hasOwn(LEFT_OUT, title)),
        left = failed.filter((failure) => !told.includes(failure));
    const text = [
        source,
        told.length
            ? `Tests that fail on this code, and not on kernel ${installed}: ${told.length}. Nothing is to be done before a release. docs/runbooks/upgrading-the-kernel.md then says what to do about each.`
            : `Nothing failed. This code changes nothing that Plumbline tests on kernel ${installed}.`,
        ...paragraphs(told),
        `Tests that pass: ${passed}.`,
        ...(skipped.length ? [`Not run:\n${skipped.map((s) => `    ${s}`).join('\n')}`] : []),
        ...left.map(({ title }) => `Left out, because ${LEFT_OUT[title]}: "${title}".`),
    ].join('\n\n');
    return { text, found: told.length > 0 };
}

/** The report of a build that failed. */
export function unbuilt(source, log) {
    const lines = stripVTControlCharacters(log).trimEnd().split('\n').slice(-LAST).map(short);
    return {
        text: [source, 'It could not be built, so nothing was tested. The last lines:', lines.join('\n')].join('\n\n'),
        found: true,
    };
}

/** The report when the kernel needs packages that only an upgrade installs. Without them every test fails, for no other reason. */
export function incomplete(source, missing) {
    return {
        text: [
            source,
            `The kernel needs packages that are not installed here, so nothing was tested: ${missing.join(', ')}.`,
        ].join('\n\n'),
        found: true,
    };
}

async function main([kernel, log]) {
    const git = (format) =>
            execFileSync('git', ['-C', kernel, 'log', '-1', `--format=${format}`], { encoding: 'utf8' }).trim(),
        source = `The kernel's main at ${git('%H')} of ${git('%cs')}.`;
    let result;
    if ((process.env.BUILT ?? 'success') !== 'success') result = unbuilt(source, fs.readFileSync(log, 'utf8'));
    else {
        const missing = place(kernel, root),
            installed = json(path.join(root, 'package.json')).dependencies[`${SCOPE}kernel`];
        result = missing.length ? incomplete(source, missing) : report(source, installed, await play());
    }
    // no other control characters: JSON writes each of them with six bytes
    const text = result.text.replace(/[^\P{Cc}\n\t]/gu, '');
    console.log(text);
    tell(text, 'report', LONGEST);
    if (result.found) tell('yes', 'found');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
    await main(process.argv.slice(2));
