// How a run that gates nothing tells what it found, in one issue: what the nightly run and the early warning share.
// A job that runs tests may not write. It hands its report to a last job with tell(), and only that job has a token.
import fs from 'node:fs';

const PER_PAGE = 100;
/** The longest report of a job. All of a nightly run travel in one environment variable, which holds 131,072 bytes, quotes escaped. */
const LONGEST = 6_000;
/** What all reports share in the issue: GitHub takes a text of 65,536 characters. */
export const TOGETHER = 60_000;

const CUT = '\n... The rest was cut. The log of the job has it.';
export const cut = (text, most) => (text.length > most ? text.slice(0, most - CUT.length) + CUT : text);

/** Gives the report of a job to the job that writes the issue, as its output `name`. As JSON it is one line, whatever it holds. */
export function tell(report, name = 'report', longest = LONGEST) {
    const file = process.env.GITHUB_OUTPUT;
    if (file) fs.appendFileSync(file, `${name}=${JSON.stringify(cut(report, longest))}\n`);
}

export const need = (name) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing.`);
    return value;
};

/** The address of the repository on GitHub. */
export const repository = () => `${need('GITHUB_SERVER_URL')}/${need('GITHUB_REPOSITORY')}`;
/** A link to the page of this run. */
export const thisRun = () => `[This run](${repository()}/actions/runs/${need('GITHUB_RUN_ID')})`;

/** @param {string} method @param {string} path @param {any} [body] */
export async function github(method, path, body) {
    const response = await fetch(`${need('GITHUB_API_URL')}/repos/${need('GITHUB_REPOSITORY')}/${path}`, {
        method,
        headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${need('GITHUB_TOKEN')}`,
            'user-agent': 'plumbline-run',
            'x-github-api-version': '2022-11-28',
        },
        body: body && JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return response.json();
}

/** The issue that is open, if there is one. Anyone may give an issue this title, so only one that a workflow opened counts. */
export async function openIssue(title) {
    for (let page = 1; ; page++) {
        const issues = await github('GET', `issues?state=open&per_page=${PER_PAGE}&page=${page}`);
        const found = issues.find((i) => i.title === title && i.user?.login === 'github-actions[bot]');
        if (found || issues.length < PER_PAGE) return found;
    }
}

/** A block in which nothing is read as markup, whatever the text holds. */
export function block(text) {
    const runs = text.match(/`+/g) ?? [],
        fence = '`'.repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
    return `${fence}text\n${text}\n${fence}`;
}
