// Serves a folder on this computer alone, in the way the host serves the site (D006): with the headers of `_headers`,
// the redirects of `_redirects`, and `404.html` for an unknown address. The browser tests use it too.
//   npm run serve          builds the site and serves it
//   npm run serve -- .     serves the source files, so that an edit shows after a reload
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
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
        const [, name, value] = /^\s+([^:]+):\s*(.*)$/.exec(line);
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
            for (const { where, name, value } of headers)
                if (where.test(address)) all[name] = all[name] ? `${all[name]}, ${value}` : value;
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

/** Serves `folder`, on a free port unless `port` names one, and leaves out the headers `without`. Answers with the server once it listens. */
export async function serve(folder, port = 0, without = []) {
    const root = path.resolve(folder),
        { headersAt, redirectAt } = rulesOf(root);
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
    const server = http.createServer((request, response) => {
        const found = find(request.url);
        if (!found) {
            response.writeHead(400).end();
            return;
        }
        const { url, address, file } = found,
            headers = headersFor(address);
        const redirect = redirectAt(address);
        if (redirect) {
            response.writeHead(redirect.status, { ...headers, location: redirect.to + url.search }).end();
            return;
        }
        const body = file ?? fileAt('/404.html');
        if (body) headers['content-type'] = TYPES[path.extname(body)] ?? 'application/octet-stream';
        response.writeHead(file ? 200 : 404, headers);
        if (body && request.method !== 'HEAD') fs.createReadStream(body).pipe(response);
        else response.end();
    });
    await new Promise((done, failed) => {
        server.once('error', failed).listen(port, '127.0.0.1', done);
    });
    return server;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const folder = process.argv[2] ?? 'dist';
    await serve(folder, 8080);
    console.log(`Plumbline, from ${path.resolve(folder)}: http://localhost:8080/`);
}
