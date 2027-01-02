// Keeps one issue about what the kernel's newest code would change for us (D003). The last job of
// .github/workflows/early-warning.yml runs it, with what build/early-warning.mjs handed over in REPORT and FOUND.
// The text of the issue is replaced, so nobody gets a message a week. Only a run that found something opens one.
import { block, cut, github, need, openIssue, repository, thisRun, TOGETHER } from './issue.mjs';

const TITLE = "What the kernel's newest code would change";

const report = JSON.parse(need('REPORT')),
    about = `${repository()}/blob/main/docs/architecture/testing.md#the-early-warning`;
const body = [
    `${thisRun()} tried our tests on code of the kernel that is not released. It blocks nothing. Each week's run replaces this text. [More about it](${about}).`,
    block(cut(report, TOGETHER)),
].join('\n\n');

const open = await openIssue(TITLE);
if (open) {
    await github('PATCH', `issues/${open.number}`, { body });
    console.log(`Replaced the text of issue ${open.number}.`);
} else if (process.env.FOUND) {
    const { number } = await github('POST', 'issues', { title: TITLE, body });
    console.log(`Opened issue ${number}.`);
} else console.log('Nothing to tell, and no issue is open.');
