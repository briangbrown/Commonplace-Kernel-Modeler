// Tells of a nightly run that failed, in one issue (D005): it opens the issue, or adds a comment while it is open.
// The last job of .github/workflows/nightly.yml runs it, with the results of the jobs before it in NEEDS,
// as { job: { result, outputs: { report } } }, and a token whose only right to write is to issues. Each part of a job that
// runs in parts has an output of its own, `report_1` and so on, because the outputs of one name replace each other.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { block, cut, github, need, openIssue, thisRun, TOGETHER } from './issue.mjs';

const TITLE = 'The nightly run failed';

/** What a job reported: one text, or one for each of its parts. A part that passed gives an empty one, and a part that was stopped or broke down gives none. */
const reportsOf = (outputs) =>
    Object.entries(outputs ?? {}).flatMap(([name, value]) => {
        const [found, part] = /^report(?:_(\d+))?$/.exec(name) ?? [];
        if (!found) return [];
        if (!value) return part ? [`Part ${part} gave no report. Its log says more.`] : [];
        return JSON.parse(value) || [];
    });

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
    const body = [`${thisRun()} of commit ${need('GITHUB_SHA')} failed.`, ...jobs].join('\n\n');
    const open = await openIssue(TITLE);
    if (open) await github('POST', `issues/${open.number}/comments`, { body });
    const { number } = open ?? (await github('POST', 'issues', { title: TITLE, body }));
    console.log(`${open ? 'Added to' : 'Opened'} issue ${number}.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
