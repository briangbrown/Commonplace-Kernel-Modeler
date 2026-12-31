// Builds the site before the browser tests, which run on it: `dist/` is what the host serves, and yesterday's `dist/` proves nothing.
// A folder that is named in PLUMBLINE_ROOT, such as a copy with a seeded defect, is served as it is.
import { execSync } from 'node:child_process';
import path from 'node:path';

export default function build() {
    if (!process.env.PLUMBLINE_ROOT)
        execSync('npm run build:site', {
            cwd: path.join(import.meta.dirname, '../..'),
            stdio: ['ignore', 'ignore', 'inherit'],
        });
}
