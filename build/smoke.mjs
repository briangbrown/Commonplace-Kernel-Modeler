// The smoke test (D006): does an address serve the files that were built here, as the host was asked to serve them?
//   node build/smoke.mjs <address> [<build.json>]
// Run `npm run build:site` on the commit first. The list is dist/build.json unless another is named, and `_headers` and
// `_redirects` are read beside it. It waits until the address serves that commit, then compares every listed file, the
// headers, which say how long a browser may keep a file, the redirects and the page for an unknown address, and starts the
// page in Chromium. While the host may still be switching over, it compares again. It names every difference that stays.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { rulesOf } from './serve.mjs';

const WAIT = 10 * 60_000, // for the host's own build, which starts when this one does
    SETTLE = 3 * 60_000, // for the host to switch over everywhere, after its first answer with the new files
    EVERY = 10_000,
    ANSWER = 60_000; // for one file, or for the page to start
/** Addresses that no file has. What comes from `/assets/` is kept for a year, and this answer there must not be. */
const UNKNOWN = ['/smoke-test/no-such-page', '/assets/no-such-file.js'];

const hash = (content) => createHash('sha256').update(content).digest('hex');
/** One line, whatever a server or a page says: a line of its own could be a command to the workflow that runs this. */
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, 500);
/** Why a request failed. `fetch` says only that it did, and keeps the reason in `cause`. */
const reason = (error) => oneLine(error.cause?.message || error.message);
/** What an address answers, without going where a redirect leads. */
async function ask(url) {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(ANSWER) });
    return { status: response.status, headers: response.headers, body: Buffer.from(await response.arrayBuffer()) };
}

/** What a served build.json says, or why it says nothing. */
async function askForBuild(base) {
    try {
        const { status, body } = await ask(new URL('/build.json', base));
        if (status !== 200) return { says: `it answers ${status} for /build.json` };
        const text = body.toString(),
            build = JSON.parse(text);
        return { text, build, says: `it serves commit ${oneLine(build.commit)}, release ${oneLine(build.release)}` };
    } catch (error) {
        return { says: error instanceof SyntaxError ? 'its /build.json is not JSON' : `no answer: ${reason(error)}` };
    }
}

/** Waits until `base` serves `commit`, and answers with its build.json. Throws when the time is over. */
export async function awaitCommit(base, commit, { wait = WAIT, every = EVERY, say = console.log } = {}) {
    const end = Date.now() + wait;
    for (let last; ; await pause(every)) {
        const { text, build, says } = await askForBuild(base);
        if (build?.commit === commit) return { text, build };
        // the host has built this commit, and its files were not those of the commit
        if (build?.commit === `${commit}+changes`)
            throw new Error(`${base} serves commit ${commit}, built from files that differ from it`);
        if (says !== last) say(`Waiting for commit ${commit}: ${says}`);
        last = says;
        if (Date.now() + every > end)
            throw new Error(
                `${base} did not serve commit ${commit} within ${Math.round(wait / 1000)} seconds. At the end: ${says}. `
                    + 'The check "Cloudflare Pages" on the commit says whether the host built it.',
            );
    }
}

/** How the served list differs from the one that was built here. */
export function listFaults(text, servedText) {
    const ours = JSON.parse(text),
        served = JSON.parse(servedText),
        faults = [];
    for (const key of ['product', 'release', 'commit', 'kernel'])
        if (served[key] !== ours[key]) faults.push(`build.json: ${key} is ${oneLine(served[key])}, not ${ours[key]}`);
    const theirs = new Map((Array.isArray(served.files) ? served.files : []).map((f) => [f.path, f]));
    for (const { path: name, sha256 } of ours.files) {
        if (!theirs.has(name)) faults.push(`build.json: ${name} is not in the list`);
        else if (theirs.get(name).sha256 !== sha256) faults.push(`build.json: ${name} has another hash`);
        theirs.delete(name);
    }
    for (const name of theirs.keys())
        faults.push(`build.json: ${oneLine(name)} is in the list, and was not built here`);
    if (!faults.length && servedText !== text) faults.push('build.json: the text differs');
    return faults;
}

/** The headers that `_headers` gives an address, compared with those of an answer. What the host adds is no fault. */
function headerFaults(rules, address, headers, isUnknown = false) {
    const faults = [];
    const expected = rules.headersAt(address);
    // the host forbids keeping the page for an unknown address at all, whatever a rule here says
    if (isUnknown) expected['cache-control'] = 'no-store';
    for (const [name, value] of Object.entries(expected)) {
        const got = headers.get(name);
        if (got === value) continue;
        faults.push(
            `${address}: the header ${name} is ${got === null ? 'missing' : `"${oneLine(got)}", not "${value}"`}`,
        );
    }
    return faults;
}

/** One listed file: its content and its headers, at the address where the host serves it. */
async function fileFaults(base, rules, { path: name, sha256, bytes }) {
    let address = name === 'index.html' ? '/' : `/${name}`;
    const faults = [];
    let answer = await ask(new URL(address, base));
    const short = address.replace(/\.html$/, ''); // where the host serves a page
    if (answer.status === 308 && short !== address) {
        const to = new URL(answer.headers.get('location') ?? '', new URL(address, base));
        if (to.href !== new URL(short, base).href)
            return [`${address}: it leads to ${oneLine(to.href)}, not to ${short}`];
        faults.push(...headerFaults(rules, address, answer.headers));
        address = short;
        answer = await ask(to);
    }
    if (answer.status !== 200) return [...faults, `${address}: the answer is ${answer.status}, not 200`];
    if (hash(answer.body) !== sha256)
        faults.push(
            `${address}: other content: ${answer.body.length} bytes with the hash ${hash(answer.body)}, not ${bytes} bytes with ${sha256}`,
        );
    return [...faults, ...headerFaults(rules, address, answer.headers)];
}

/** One line of `_redirects`, tried with a made-up address when it stands for many. */
async function redirectFaults(base, rules, from) {
    const faults = [];
    for (const address of from.includes('*') ? [from.replace('*', ''), from.replace('*', 'some/page')] : [from]) {
        const { status, to } = rules.redirectAt(address),
            answer = await ask(new URL(address, base)),
            location = answer.headers.get('location');
        if (answer.status !== status || !location || new URL(location, base).href !== new URL(to, base).href)
            faults.push(`${address}: the answer is ${answer.status} to ${oneLine(location)}, not ${status} to ${to}`);
        else faults.push(...headerFaults(rules, address, answer.headers));
    }
    return faults;
}

/** An address that no file and no redirect has. Without a page for it, the host would answer with the application. */
async function unknownFaults(base, rules, files, address) {
    const { status, headers, body } = await ask(new URL(address, base)),
        page = files.find((f) => f.path === '404.html'),
        faults = [];
    if (status !== 404) faults.push(`${address}: the answer to an unknown address is ${status}, not 404`);
    if (hash(body) !== page?.sha256) faults.push(`${address}: an unknown address does not show 404.html`);
    return [...faults, ...headerFaults(rules, address, headers, true)];
}

/** Everything that can be compared without a browser. */
export async function servedFaults(base, listFile, servedText) {
    const text = fs.readFileSync(listFile, 'utf8'),
        { files } = JSON.parse(text),
        rules = rulesOf(path.dirname(listFile));
    const faults = listFaults(text, servedText);
    const look = async (what, found) => {
        try {
            faults.push(...(await found()));
        } catch (error) {
            faults.push(`${what}: no answer: ${reason(error)}`);
        }
    };
    for (const file of files) await look(`/${file.path}`, () => fileFaults(base, rules, file));
    await look('/build.json', async () =>
        headerFaults(rules, '/build.json', (await ask(new URL('/build.json', base))).headers),
    );
    for (const from of rules.redirected) await look(from, () => redirectFaults(base, rules, from));
    for (const address of UNKNOWN) await look(address, () => unknownFaults(base, rules, files, address));
    return faults;
}

/** In the page: waits until the first model is drawn, or throws when that takes too long. */
const untilDrawn = (time) =>
    Promise.race([
        plumbline.ready.then(() => plumbline.drawn()),
        new Promise((_, failed) => {
            setTimeout(() => failed(new Error(`no model is drawn after ${time / 1000} seconds`)), time);
        }),
    ]);

/** Starts the application in `page`, a page that has not been used, as somebody who opens the address for the first time. */
export async function startFaults(page, base, build, time = ANSWER) {
    const faults = [];
    const fault = (what, text) => faults.push(`In the browser, ${what}: ${oneLine(text)}`);
    await page.exposeBinding('reportSmoke', (_, text) => fault('against the security policy', text));
    await page.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (e) =>
            reportSmoke(`${e.effectiveDirective}: ${e.blockedURI || 'inline'}`),
        ),
    );
    page.on('pageerror', (e) => fault('an error', e.message));
    page.on('console', (m) => m.type() === 'error' && fault('an error in the console', m.text()));
    page.on('requestfailed', (r) => fault('a failed request', `${r.url()}: ${r.failure()?.errorText}`));
    page.on('response', (r) => r.status() >= 400 && fault('a failed request', `${r.url()}: ${r.status()}`));
    try {
        await page.goto(String(base), { timeout: time });
        // boot.js puts an alert in this place when the application does not load
        const start = await page.waitForFunction(
            () => document.querySelector('#loading [role=alert]')?.textContent || ('plumbline' in window && 'started'),
            null,
            { timeout: time },
        );
        const says = await start.jsonValue();
        if (says === 'started') await page.evaluate(untilDrawn, time);
        else fault('the page does not start', says);
        const stamp = await page.evaluate(() => {
            const line = document.querySelector('#build');
            return line instanceof HTMLElement ? { ...line.dataset, text: line.textContent } : { text: '' };
        });
        for (const key of ['release', 'commit', 'kernel'])
            if (stamp[key] !== build[key]) fault(`the page names another ${key}`, stamp[key]);
        for (const part of [build.release, build.commit.slice(0, 7)])
            if (!stamp.text.includes(part)) fault(`the line at the bottom does not show ${part}`, stamp.text);
    } catch (error) {
        fault('the page does not start', error.message);
    }
    return faults;
}

/**
 * The differences that stay. The host does not switch over everywhere at once: for some seconds one answer has the new files,
 * and the next one the old files and headers (the release of 0.1.0). So everything is compared again until nothing differs,
 * or until `settle` is over. `look` takes the served list and answers with the differences.
 */
export async function lastingFaults(base, commit, look, options = {}) {
    const { wait = WAIT, settle = SETTLE, every = EVERY, say = console.log } = options;
    let { text } = await awaitCommit(base, commit, { wait, every, say });
    for (const end = Date.now() + settle; ; ) {
        const faults = await look(text);
        if (!faults.length || Date.now() + every > end) return faults;
        say(
            `${faults.length} differences, the first: ${faults[0]}. The host may be switching over, so they are compared again.`,
        );
        await pause(every);
        ({ text } = await awaitCommit(base, commit, { wait: settle, every, say }));
    }
}

async function main([address, listFile = 'dist/build.json']) {
    const base = new URL(address);
    if (base.href !== `${base.origin}/`) throw new Error(`${address} is not the address of a site`);
    const build = JSON.parse(fs.readFileSync(listFile, 'utf8'));

    const { chromium } = await import('@playwright/test'),
        { default: config } = await import('../playwright.config.mjs');
    const browser = await chromium.launch(config.use.launchOptions);
    let faults;
    try {
        faults = await lastingFaults(base, build.commit, async (text) => {
            const found = await servedFaults(base, listFile, text),
                page = await browser.newPage(); // with a storage and a cache of its own
            found.push(...(await startFaults(page, base, build)));
            await page.close();
            return found;
        });
    } finally {
        await browser.close();
    }

    const what = `${base} and the build of release ${build.release}, commit ${build.commit}`;
    if (faults.length) throw new Error([`${faults.length} differences between ${what}:`, ...faults].join('\n- '));
    console.log(`No difference between ${what}: ${build.files.length} files, each with its hash and headers.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
    try {
        if (!process.argv[2]) throw new Error('Say which address: node build/smoke.mjs <address> [<build.json>]');
        await main(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
