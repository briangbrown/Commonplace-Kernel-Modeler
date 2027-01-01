// Tells of a nightly run that failed, in one issue (D005): it opens the issue, or adds a comment while it is open.
// The last job of .github/workflows/nightly.yml runs it, with the results of the jobs before it in NEEDS,
// as { job: { result, outputs: { report } } }, and a token whose only right to write is to issues. Each part of a job that
// runs in parts has an output of its own, `report_1` and so on, because the outputs of one name replace each other.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const TITLE = 'The nightly run failed';
const PER_PAGE = 100;
/** The longest report of a job. All of them travel in one environment variable, which holds 131,072 bytes, quotes escaped. */
const LONGEST = 6_000;
/** What all reports share in the issue: GitHub takes a text of 65,536 characters. */
const TOGETHER = 60_000;

const CUT = '\n... The rest was cut. The log of the job has it.';
const cut = (text, most) => (text.length > most ? text.slice(0, most - CUT.length) + CUT : text);

/** Gives the report of a job to the job that writes the issue, as its output `name`. As JSON it is one line, whatever it holds. */
export function tell(report, name = 'report') {
    const file = process.env.GITHUB_OUTPUT;
    if (file) fs.appendFileSync(file, `${name}=${JSON.stringify(cut(report, LONGEST))}\n`);
}

const need = (name) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing.`);
    return value;
};

/** @param {string} method @param {string} path @param {any} [body] */
async function github(method, path, body) {
    const response = await fetch(`${need('GITHUB_API_URL')}/repos/${need('GITHUB_REPOSITORY')}/${path}`, {
        method,
        headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${need('GITHUB_TOKEN')}`,
            'user-agent': 'nightly-run',
            'x-github-api-version': '2022-11-28',
        },
        body: body && JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return response.json();
}

/** The issue that is open, if there is one. Anyone may give an issue this title, so only one that a workflow opened counts. */
async function openIssue() {
    for (let page = 1; ; page++) {
        const issues = await github('GET', `issues?state=open&per_page=${PER_PAGE}&page=${page}`);
        const found = issues.find((i) => i.title === TITLE && i.user?.login === 'github-actions[bot]');
        if (found || issues.length < PER_PAGE) return found;
    }
}

/** What a job reported: one text, or one for each of its parts. A part that passed gives an empty one, and a part that was stopped or broke down gives none. */
const reportsOf = (outputs) =>
    Object.entries(outputs ?? {}).flatMap(([name, value]) => {
        const [found, part] = /^report(?:_(\d+))?$/.exec(name) ?? [];
        if (!found) return [];
        if (!value) return part ? [`Part ${part} gave no report. Its log says more.`] : [];
        return JSON.parse(value) || [];
    });

/** A block in which nothing is read as markup, whatever the text holds. */
function block(text) {
    const runs = text.match(/`+/g) ?? [],
        fence = '`'.repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
    return `${fence}text\n${text}\n${fence}`;
}

async function main() {
    const failed = Object.entries(JSON.parse(need('NEEDS'))).filter(([, { result }]) => result !== 'success');
    if (!failed.length) {
        console.log('Every job of the nightly run passed.');
        return;
    }
    const found = failed.map(([name, { result, outputs }]) => ({ name, result, reports: reportsOf(outputs) })),
        room = Math.floor(TOGETHER / Math.max(1, found.flatMap(({ reports }) => reports).length));
    const jobs = found.map(({ name, result, reports }) => {
        const report = reports.map((text) => cut(text, room)).join('\n');
        return `**${name}**: ${result}${report ? `\n\n${block(report)}` : ', without a report. Its log says more.'}`;
    });
    const run = `${need('GITHUB_SERVER_URL')}/${need('GITHUB_REPOSITORY')}/actions/runs/${need('GITHUB_RUN_ID')}`;
    const body = [`[This run](${run}) of commit ${need('GITHUB_SHA')} failed.`, ...jobs].join('\n\n');
    const open = await openIssue();
    if (open) await github('POST', `issues/${open.number}/comments`, { body });
    const { number } = open ?? (await github('POST', 'issues', { title: TITLE, body }));
    console.log(`${open ? 'Added to' : 'Opened'} issue ${number}.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
