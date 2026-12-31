// The kernel's MCP server runs a call that was canceled while it waited.
// No register row: the application does not use the server.
//
// Feature request: a canceled call that has not started is not run
//
// What you are trying to do:
//   Let a person stop an agent that has sent several edits. The server runs one call at a time, in order.
//   docs/kernel/MCP.md says that a cancel does not stop a call that is running, and that is fine.
//   But the cancel waits in the same line as the calls, so a call that has not started is run as well.
// What you would like:
//   The server reads `notifications/cancelled` when it arrives, and drops the call it names if that call is still waiting.
// What you have tried instead:
//   Sending one call at a time and holding the rest back in the client. Then the client cannot send calls together.
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const call = (id, name, args = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const command = fileURLToPath(new URL('bin.js', import.meta.resolve('@commonplace-technologies/kernel-mcp')));
const scene = join(tmpdir(), `no-such-scene-${process.pid}.json`); // a new scene, never saved
const input = [
    call(1, 'make_box', { corner: [0, 0, 0], size: [1, 1, 1] }),
    call(2, 'make_box', { corner: [5, 0, 0], size: [1, 1, 1] }),
    { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 2, reason: 'stopped by the user' } },
    call(3, 'scene_summary'),
]
    .map((message) => JSON.stringify(message))
    .join('\n');
const run = spawnSync(process.execPath, [command, scene], { input: `${input}\n`, encoding: 'utf8' });
const answers = run.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const { faceCount } = answers.find((answer) => answer.id === 3).result.structuredContent.models[0];

console.log(`Now:    two boxes sent, the second canceled at once: the model has ${faceCount} faces`);
console.log('Wanted: 6 faces, the first box alone');
const closed = faceCount === 6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
