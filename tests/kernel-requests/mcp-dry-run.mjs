// The kernel's MCP server makes the edit when `dryRun: true` is given to a tool that does not list it.
// No register row: the application does not use the server.
//
// Bug report: transform_model, delete_model and set_units ignore dryRun and make the edit
//
// What you expected:
//   The server's instructions tell an agent "Every edit takes dryRun: true to ask whether it would run without making it."
//   So transform_model with dryRun: true leaves the model where it is, or the call is refused because the field is unknown.
// What happened:
//   The model moves. delete_model deletes the model and set_units changes the unit in the same way.
//   The three tools do not list the field, and unknown fields are dropped in silence, so a misspelled field passes too.
// Anything else:
//   Refusing unknown fields on every tool would also catch the misspelled ones.
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const call = (id, name, args = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const command = fileURLToPath(new URL('bin.js', import.meta.resolve('@commonplace-technologies/kernel-mcp')));
const scene = join(tmpdir(), `no-such-scene-${process.pid}.json`); // a new scene, never saved
const input = [
    call(1, 'make_box', { corner: [0, 0, 0], size: [1, 1, 1] }),
    call(2, 'transform_model', { translate: [10, 0, 0], dryRun: true }),
    call(3, 'scene_summary'),
]
    .map((message) => JSON.stringify(message))
    .join('\n');
const run = spawnSync(process.execPath, [command, scene], { input: `${input}\n`, encoding: 'utf8' });
const answers = run.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const { min } = answers.find((answer) => answer.id === 3).result.structuredContent.models[0].bounds;

console.log(`Now:    after a dry run that moves a box by 10, the box starts at x ${min[0]}`);
console.log('Wanted: x 0, where it was');
const closed = min[0] === 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
