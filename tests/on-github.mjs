// Runs a script of build/ that writes an issue, with a small server that stands in for GitHub.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

export const BOT = { login: 'github-actions[bot]' };

/**
 * Answers what the script printed, and what it wrote, in order.
 * @param {{ after: (act: () => void) => void }} t The test, which stops the server at its end.
 * @param {string} script Its name in build/.
 * @param {Record<string, string>} given What the jobs before it handed over.
 * @param {any[]} [issues] Those that are open.
 */
export async function runOnGitHub(t, script, given, issues = []) {
    const written = [];
    const server = http.createServer(async (request, response) => {
        let body = '';
        for await (const part of request) body += part;
        const url = new URL(request.url, 'http://github');
        assert.equal(request.headers.authorization, 'Bearer a-token');
        const page = Number(url.searchParams.get('page'));
        if (body && JSON.parse(body).body.length > 65_536) response.statusCode = 422; // as GitHub answers
        if (request.method !== 'GET') written.push({ how: request.method, to: url.pathname, ...JSON.parse(body) });
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(page ? issues.slice((page - 1) * 100, page * 100) : { number: 501 }));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
    t.after(() => server.close());
    const address = /** @type {{ port: number }} */ (server.address());
    const env = {
        GITHUB_API_URL: `http://127.0.0.1:${address.port}`,
        GITHUB_SERVER_URL: 'https://github.example',
        GITHUB_REPOSITORY: 'owner/name',
        GITHUB_RUN_ID: '42',
        GITHUB_SHA: 'abc123',
        GITHUB_TOKEN: 'a-token',
        ...given,
    };
    const child = spawn(process.execPath, [path.join(import.meta.dirname, '../build', script)], { env });
    let printed = '';
    for (const stream of [child.stdout, child.stderr])
        stream.on('data', (d) => {
            printed += d;
        });
    const status = await new Promise((done) => child.on('close', done));
    assert.equal(status, 0, printed);
    return { printed: printed.trim(), written };
}
