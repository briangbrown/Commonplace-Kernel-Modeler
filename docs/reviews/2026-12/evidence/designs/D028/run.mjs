import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const page0 = `<!doctype html><title>x</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'"><script type="module" src="/main.js"></script>`;
const main = `window.job=(url,msgs)=>new Promise((res)=>{const w=new Worker(url,{type:'module'});const out=[];let i=0;const t0=performance.now();w.onerror=(e)=>res([...out,{workerError:e.message}]);w.onmessage=(e)=>{if(e.data&&e.data.sourceName)return;if(e.data==='ready')out.push({startMs:Math.round(performance.now()-t0)});else out.push(e.data);if(i>=msgs.length){w.terminate();res(out);return;}w.postMessage(msgs[i++]);};});window.bytes=async(f)=>new Uint8Array(await(await fetch(f)).arrayBuffer());`;
const server = http.createServer((q, r) => { const p = q.url.split('?')[0]; const csp = p.includes('worker') ? "default-src 'none'; script-src 'self'" : "default-src 'none'; script-src 'self'; connect-src 'self'";
  if (p === '/') { r.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': csp }); r.end(page0); return; }
  if (p === '/main.js') { r.writeHead(200, { 'content-type': 'text/javascript', 'content-security-policy': csp }); r.end(main); return; }
  const f = 'site' + p; if (!existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', 'content-security-policy': csp }); r.end(readFileSync(f)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://localhost:${server.address().port}/`;
const b = await chromium.launch(); const p = await b.newPage(); p.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 300))); p.on('requestfailed', (q) => console.log('failed', q.url()));
await p.goto(base); await p.waitForFunction(() => window.job);
for (const longest of [4096, 8192]) console.log('pdf', longest, JSON.stringify(await p.evaluate(async (longest) => job('/pdfworker.js', [{ data: await bytes('/test.pdf'), longest }]), longest)));
console.log('dom', JSON.stringify(await p.evaluate(() => job('/domworker.js', [{}]))));
console.log('readers', JSON.stringify(await p.evaluate(async () => job('/readworker.js', [{ kind: 'step', bytes: await bytes('/as1.stp') }, { kind: 'dxf', bytes: await bytes('/outline.dxf') }, { kind: 'dxf', bytes: await bytes('/lines50k.dxf') }, { kind: 'ifc', bytes: await bytes('/w.ifc') }, { kind: 'stl', bytes: await bytes('/box-cyl.stl') }])), null, 1));
await b.close(); server.close();
