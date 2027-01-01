// The local server answers as the host does (D006). `npm run serve` and the browser tests use it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { builder, serve } from '../build/serve.mjs';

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
            '# A comment\n/*\n  X-Everywhere: yes\n  X-Twice: one\n  Cache-Control: no-cache\n\n/assets/*\n  X-Twice: two\n  ! Cache-Control\n  Cache-Control: immutable\n',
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
const get = (address, method = 'GET', from = server, headers = {}) =>
    new Promise((done, failed) => {
        http.request({ host: '127.0.0.1', port: from.address().port, path: address, method, headers }, (response) => {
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
        [script.status, script.headers['content-type'], script.headers['x-twice'], script.headers['cache-control']],
        [200, 'text/javascript', 'one, two', 'immutable'],
        'two rules give both values, and a line with ! takes the first one away',
    );
    const { status, body, headers } = await get('/', 'HEAD');
    assert.deepEqual([status, body, headers['x-everywhere']], [200, '', 'yes']);
});

test('a browser that holds a file is told when it is the same, and gets another one', async (t) => {
    const ask = (etag) => get('/assets/a.js', 'GET', server, { 'if-none-match': etag }),
        { etag } = (await get('/assets/a.js')).headers,
        same = await ask(etag);
    assert.deepEqual([same.status, same.body, same.headers['cache-control']], [304, '', 'immutable']);
    t.after(() => fs.writeFileSync(path.join(site, 'assets/a.js'), 'export {};'));
    fs.writeFileSync(path.join(site, 'assets/a.js'), 'export { };');
    const other = await ask(etag);
    assert.deepEqual([other.status, other.body], [200, 'export { };']);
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

test('an unknown address gets the page for it, which nobody keeps, whatever a rule says', async () => {
    for (const address of ['/nothing.js', '/assets', '/assets/', '/assets/b.js', '/deep/er/']) {
        const { status, body, headers } = await get(address);
        assert.deepEqual(
            [status, body, headers['content-type'], headers['x-everywhere'], headers['cache-control']],
            [404, 'No page here', 'text/html', 'yes', 'no-store'],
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

test('after an edit, a reload of the page builds the site again, and shows why it cannot', async (t) => {
    const project = path.join(folder, 'project'),
        write = (name, text) => {
            fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
            fs.writeFileSync(path.join(project, name), text);
        };
    // stand in for the two stages: each says in a log that it ran, and the page is made of what both made
    write('build/libraries.mjs', "import fs from 'node:fs';\nfs.appendFileSync('log', 'libraries ');\n");
    write(
        'build/site.mjs',
        `import fs from 'node:fs';
fs.appendFileSync('log', 'site ');
if (fs.readFileSync('src/app.js', 'utf8') === '(') throw new Error('a bracket is open');
fs.mkdirSync('dist', { recursive: true });
fs.copyFileSync('_headers', 'dist/_headers');
fs.writeFileSync('dist/index.html', fs.readdirSync('src').map((f) => fs.readFileSync('src/' + f, 'utf8')).join());
`,
    );
    write('_headers', '/*\n  X-Made: first\n');
    write('src/app.js', 'one');
    write('src/more.js', 'two');
    const build = builder(project);
    assert.equal(build(), '');
    const local = await serve(path.join(project, 'dist'), 0, [], build);
    t.after(() => {
        local.close();
        local.closeAllConnections();
    });
    /** What a reload shows, and which stages ran for it. */
    const reload = async (address = '/') => {
        fs.rmSync(path.join(project, 'log'), { force: true });
        const { status, body, headers } = await get(address, 'GET', local),
            log = path.join(project, 'log');
        return [status, body, headers['x-made'], fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim() : ''];
    };
    assert.deepEqual(await reload(), [200, 'one,two', 'first', ''], 'nothing has changed');

    write('src/app.js', 'three');
    assert.deepEqual(await reload('/?empty'), [200, 'three,two', 'first', 'site'], 'a source');
    fs.rmSync(path.join(project, 'src/more.js'));
    assert.deepEqual(await reload(), [200, 'three', 'first', 'site'], 'a file that is gone');
    write('_headers', '/*\n  X-Made: again\n');
    assert.deepEqual(await reload(), [200, 'three', 'again', 'site'], 'the headers');
    write('package.json', '{}');
    assert.deepEqual(await reload(), [200, 'three', 'again', 'libraries site'], 'a package');

    write('src/app.js', '(');
    for (const time of ['first', 'second']) {
        const [status, body, , ran] = await reload();
        assert.deepEqual([status, ran], [500, 'site'], `the ${time} time`);
        assert.match(body, /^The build failed\.[\s\S]*a bracket is open/);
    }
    write('src/app.js', 'four');
    assert.deepEqual(await reload('/index.html'), [200, 'four', 'again', 'site'], 'the repair');
});
