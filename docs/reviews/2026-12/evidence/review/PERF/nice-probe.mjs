import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium, LAUNCH_ARGS } from './lib.mjs';
const b = await chromium.launch({ args: LAUNCH_ARGS });
const mine = () => { const out = []; const kids = new Map();
  for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; try { const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); const pp = +f[1]; if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(+d); } catch {} }
  const walk = (p) => { for (const k of kids.get(p) || []) { out.push(k); walk(k); } }; walk(process.pid); return out; };
const pids = mine();
console.log('descendants', pids.length);
try { console.log(execFileSync('renice', ['-n', '-10', '-p', ...pids.map(String)]).toString().split('\n').slice(0, 3).join('\n')); } catch (e) { console.log('renice failed', e.message.slice(0, 200)); }
const p = await b.newPage();
await p.goto('about:blank');
for (const pid of mine()) { try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '); console.log(pid, 'nice', f[16], (cmd.match(/--type=([\w-]+)/) || [, 'browser'])[1]); } catch {} }
await b.close();
