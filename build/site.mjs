// Assembles the folder Cloudflare Pages serves: the app's static files and
// nothing else (no tests, sources or package files). Run after `npm run build`.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const FILES = ['index.html', 'app.js', 'vendor.js', 'vendor.js.LEGAL.txt', 'THIRD-PARTY-NOTICES.txt', '404.html', '404.css', '_headers', '_redirects'];
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of FILES) cpSync(f, `dist/${f}`);
console.log(`dist/: ${FILES.join(', ')}`);
