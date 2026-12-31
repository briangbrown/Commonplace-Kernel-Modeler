// The local server answers as the host does (D006). `npm run serve` and the browser tests use it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { serve } from '../build/serve.mjs';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'serve-')),
    site = path.join(folder, 'site');
let server;
before(async () => {
    for (const [name, text] of Object.entries({
        'secret.txt': 'Not for the browser',
        'site/index.html': 'The start page',
        'site/404.html': 'No page here',
        'site/assets/a.js': 'export {};',
        'site/_headers':
            '# A comment\n/*\n  X-Everywhere: yes\n  Cache-Control: no-cache\n\n/assets/*\n  Cache-Control: immutable\n',
        'site/_redirects': '# A comment\n/old https://other.example/ 302\n/old/* https://other.example/:splat 302\n',
    })) {
        fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
        fs.writeFileSync(path.join(folder, name), text);
    }
    server = await serve(site);
});
after(() => {
    server.close();
    server.closeAllConnections();
    fs.rmSync(folder, { recursive: true });
});

/** The answer to an address that is sent as it is written. */
const get = (address, method = 'GET') =>
    new Promise((done, failed) => {
        http.request({ host: '127.0.0.1', port: server.address().port, path: address, method }, (response) => {
            let body = '';
            response
                .on('data', (d) => {
                    body += d;
                })
                .on('end', () => done({ status: response.statusCode, body, headers: response.headers }));
        })
            .on('error', failed)
            .end();
    });

test('a file comes with its type, and with the headers of every rule that matches its address', async () => {
    const page = await get('/'),
        script = await get('/assets/a.js?version=2');
    assert.deepEqual(
        [
            page.status,
            page.body,
            page.headers['content-type'],
            page.headers['x-everywhere'],
            page.headers['cache-control'],
        ],
        [200, 'The start page', 'text/html', 'yes', 'no-cache'],
    );
    assert.deepEqual(
        [script.status, script.headers['content-type'], script.headers['cache-control']],
        [200, 'text/javascript', 'no-cache, immutable'],
    );
    const { status, body, headers } = await get('/', 'HEAD');
    assert.deepEqual([status, body, headers['x-everywhere']], [200, '', 'yes']);
});

test('a redirect keeps the rest of the address', async () => {
    for (const [from, to] of [
        ['/old', 'https://other.example/'],
        ['/old/a/b?c=d', 'https://other.example/a/b?c=d'],
    ]) {
        const { status, headers } = await get(from);
        assert.deepEqual([status, headers.location], [302, to]);
    }
    assert.equal((await get('/older')).status, 404);
});

test('an unknown address gets the page for it', async () => {
    for (const address of ['/nothing.js', '/assets', '/assets/', '/deep/er/']) {
        const { status, body, headers } = await get(address);
        assert.deepEqual(
            [status, body, headers['content-type'], headers['x-everywhere']],
            [404, 'No page here', 'text/html', 'yes'],
            address,
        );
    }
});

test('nothing outside the folder is served, nor are the files with the rules', async () => {
    assert.equal(server.address().address, '127.0.0.1', 'and nobody outside this computer is answered');
    for (const address of [
        '/../secret.txt',
        '/..%2fsecret.txt',
        '/assets/..%2f..%2fsecret.txt',
        '/_headers',
        '/_redirects',
        '/assets/..%2f_headers',
    ])
        assert.deepEqual(await get(address).then(({ status, body }) => [status, body]), [404, 'No page here'], address);
    for (const address of ['/%', '/a%00b']) assert.equal((await get(address)).status, 400, address);
    assert.equal((await get('/')).status, 200, 'and it still runs');
});
