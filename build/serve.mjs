// Serves a folder on this computer alone, in the way the host serves the site (D006): with the headers of `_headers`,
// the redirects of `_redirects`, and `404.html` for an unknown address, which no browser may keep. A browser that holds a
// file already is told when it is the same. The browser tests use it too.
//   npm run serve                  builds the site and serves it. An edit shows after a reload, which builds it again
//   npm run serve -- <folder>      serves a folder as it is, such as the site of another build
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.map': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain',
};
const RULES = ['_headers', '_redirects']; // the host reads these, and serves neither

/** The lines of a rule file, without the empty ones and the comments. */
const linesOf = (file) =>
    fs.existsSync(file)
        ? fs
              .readFileSync(file, 'utf8')
              .split(/\r?\n/)
              .filter((l) => l.trim() && !l.startsWith('#'))
        : [];
/** Finds the addresses that a pattern means, in which `*` stands for any text. */
const pattern = (text) =>
    new RegExp(
        `^${text
            .split('*')
            .map((part) => part.replace(/[\\^$.+?()[\]{}|]/g, '\\$&'))
            .join('(.*)')}$`,
    );

function headerRules(lines) {
    const rules = [];
    let where = null;
    for (const line of lines) {
        if (!/^\s/.test(line)) {
            where = pattern(line.trim());
            continue;
        }
        // `! Name` takes away what the rules before gave
        const [, name, value] = /^\s+! ([^:]+)$/.exec(line) ?? /^\s+([^:]+):\s*(.*)$/.exec(line);
        rules.push({ where, name: name.trim().toLowerCase(), value });
    }
    return rules;
}
const redirectRules = (lines) =>
    lines.map((line) => {
        const [from, to, status] = line.split(/\s+/);
        return { from, where: pattern(from), to, status: Number(status) };
    });

/** What `_headers` and `_redirects` in `folder` ask of the host. The smoke test asks whether the host does it. */
export function rulesOf(folder) {
    const headers = headerRules(linesOf(path.join(folder, '_headers'))),
        redirects = redirectRules(linesOf(path.join(folder, '_redirects')));
    return {
        /** The headers of an address. Like the host, which gives both values when two rules name one header. */
        headersAt(address) {
            const all = {};
            for (const { where, name, value } of headers) {
                if (!where.test(address)) continue;
                if (value === undefined) delete all[name];
                else all[name] = all[name] ? `${all[name]}, ${value}` : value;
            }
            return all;
        },
        /** Where an address leads, and with which status, or null when no rule names it. */
        redirectAt(address) {
            const rule = redirects.find((r) => r.where.test(address));
            return rule ? { status: rule.status, to: rule.to.replace(':splat', rule.where.exec(address)[1]) } : null;
        },
        /** The addresses that the redirects name, as they are written. */
        redirected: redirects.map(({ from }) => from),
    };
}

/**
 * Serves `folder`, on a free port unless `port` names one, and leaves out the headers `without`. Answers with the server once it listens.
 * `renew` is called before the page is answered. What it says went wrong is shown in place of the page.
 */
export async function serve(folder, port = 0, without = [], renew = () => '') {
    const root = path.resolve(folder);
    let { headersAt, redirectAt } = rulesOf(root);
    const headersFor = (address) =>
        Object.fromEntries(Object.entries(headersAt(address)).filter(([name]) => !without.includes(name)));
    const fileAt = (address) => {
        const file = path.join(root, address.endsWith('/') ? `${address}index.html` : address);
        return file.startsWith(root + path.sep)
            && !RULES.includes(path.relative(root, file))
            && fs.statSync(file, { throwIfNoEntry: false })?.isFile()
            ? file
            : null;
    };
    /** What was asked for, or null when it is not an address, or not one that a file can have. */
    const find = (asked) => {
        try {
            const url = new URL(asked, 'http://localhost'),
                address = decodeURIComponent(url.pathname);
            return { url, address, file: fileAt(address) };
        } catch {
            return null;
        }
    };
    /** Renews the folder before its page is answered. Says whether it could. */
    const renewed = (asked, response) => {
        if (!/^\/(?:index\.html)?(?:\?|$)/.test(asked)) return true;
        const wrong = renew();
        if (wrong) response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(wrong);
        else ({ headersAt, redirectAt } = rulesOf(root));
        return !wrong;
    };
    /** Answers with a file, or with the page for an address that has none. */
    const show = (file, headers, request, response) => {
        const shown = file ?? fileAt('/404.html'),
            body = shown && fs.readFileSync(shown);
        if (shown) headers['content-type'] = TYPES[path.extname(shown)] ?? 'application/octet-stream';
        // whatever the rules say: under such an address there may be a file tomorrow
        if (!file) headers['cache-control'] = 'no-store';
        else headers.etag = `"${createHash('sha256').update(body).digest('hex')}"`;
        const same = file && request.headers['if-none-match'] === headers.etag;
        response.writeHead(same ? 304 : file ? 200 : 404, headers).end(same || request.method === 'HEAD' ? null : body);
    };
    const answer = (request, response) => {
        const found = find(request.url);
        if (!found) {
            response.writeHead(400).end();
            return;
        }
        const { url, address, file } = found,
            headers = headersFor(address),
            redirect = redirectAt(address);
        if (redirect) response.writeHead(redirect.status, { ...headers, location: redirect.to + url.search }).end();
        else show(file, headers, request, response);
    };
    const server = http.createServer((request, response) => {
        if (renewed(request.url, response)) answer(request, response);
    });
    await new Promise((done, failed) => {
        server.once('error', failed).listen(port, '127.0.0.1', done);
    });
    return server;
}

/** What each stage of the build is made from, in order. The second one also uses what the first one makes. */
const STAGES = [
    ['libraries', ['build/**/*', 'package.json', 'package-lock.json', 'src/base/schema/library.ts']],
    ['site', ['src/**/*', '*.html', '*.css', 'LICENSE', 'NOTICE', '_headers', '_redirects']],
];

/**
 * Answers a function that builds `dist/` in `root`, and builds again only what an edit since the last time has changed.
 * It answers with what the build says when it fails, or with nothing.
 */
export function builder(root) {
    const timeOf = (file) => fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.mtimeMs,
        stateOf = (sources) =>
            fs
                .globSync(sources, { cwd: root })
                .sort()
                .map((file) => `${file} ${timeOf(file)}`)
                .join('\n');
    const stages = STAGES.map(([name, sources]) => ({ name, sources, built: null }));
    return () => {
        for (const [i, stage] of stages.entries()) {
            const now = stateOf(stage.sources); // before the build, so that an edit during it counts as a new one
            if (now === stage.built) continue;
            for (const later of stages.slice(i)) later.built = null;
            const { status, stderr } = spawnSync(process.execPath, [`build/${stage.name}.mjs`], {
                cwd: root,
                encoding: 'utf8',
            });
            if (status !== 0) return `The build failed.\n\n${stderr}`;
            stage.built = now;
        }
        return '';
    };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const folder = process.argv[2],
        build = folder ? undefined : builder('.');
    const wrong = build?.();
    if (wrong) {
        console.error(wrong);
        process.exit(1);
    }
    await serve(folder ?? 'dist', 8080, [], build);
    console.log(`Plumbline, from ${path.resolve(folder ?? 'dist')}: http://localhost:8080/`);
}
