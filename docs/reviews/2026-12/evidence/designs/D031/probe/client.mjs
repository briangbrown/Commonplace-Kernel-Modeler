// Drives server.mjs by hand, line by line, in both handshakes.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
const run = (name, lines, wait = 700) => new Promise((done) => {
  const child = spawn(process.execPath, [new URL('./server.mjs', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; createInterface({ input: child.stdout }).on('line', (l) => out.push(l)); let err = ''; child.stderr.on('data', (d) => (err += d));
  (async () => { for (const l of lines) { child.stdin.write(JSON.stringify(l) + '\n'); await new Promise((r) => setTimeout(r, wait)); } child.stdin.end(); })();
  child.on('exit', (code) => { console.log('\n== ' + name + ' exit ' + code); out.forEach((l) => console.log(l.slice(0, 700))); if (err) console.log('stderr: ' + err.trim().slice(0, 400)); done(); });
});
const init = (v) => [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: v, capabilities: {}, clientInfo: { name: 'c', version: '1' } } }, { jsonrpc: '2.0', method: 'notifications/initialized' }];
await run('2025 handshake', [...init('2025-11-25'), { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'box', arguments: { size: 2, dryRun: true } } },
  { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'slow', arguments: {} } },
  { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 4, reason: 'x' } }]);
await run('older 2024 handshake', [...init('2024-11-05')]);
await run('2026 discover', [{ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'c', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} } } }]);
