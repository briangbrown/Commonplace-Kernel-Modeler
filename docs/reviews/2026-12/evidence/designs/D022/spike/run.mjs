import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const policies = { strict: "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'", 'strict + trusted types': "default-src 'none'; script-src 'self'; style-src 'self'; require-trusted-types-for 'script'; trusted-types 'none'" };
let policy;
const srv = http.createServer((q, r) => { const f = path.join(import.meta.dirname, 'site', path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html', 'content-security-policy': policy }); r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch(); console.log(b.version());
for (const [pn, p] of Object.entries(policies)) for (const k of ['native', 'lit', 'preact']) {
  policy = p; const page = await b.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(`http://127.0.0.1:${srv.address().port}/${k}.html`);
  const out = await page.evaluate(() => {
    if (!globalThis.mount) return 'did not start';
    const med = (f, n = 9) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(i); document.body.offsetHeight; t.push(performance.now() - a); } return +t.sort((x, y) => x - y)[n >> 1].toFixed(1); };
    try {
      const make = med(() => { document.querySelector('#host').remove(); const d = document.createElement('div'); d.id = 'host'; document.body.append(d); globalThis.api = mount(d); });
      const select = med((i) => api.select('i' + (i * 7 + 1)));
      const row = document.querySelector('#i900'); row.focus(); api.select('i5'); api.remove('i899'); api.remove('i3');
      const kept = document.activeElement === row && row.isConnected;
      const input = document.querySelector('input'); input.focus(); input.value = 'Roof over'; input.setSelectionRange(4, 4); api.select('i9');
      return { make, select, rowFocusKept: kept, typingKept: document.activeElement === input && input.value === 'Roof over' && input.selectionStart === 4 };
    } catch (e) { return String(e); }
  });
  console.log(pn, '|', k, '|', JSON.stringify(out), errs.length ? '| errors: ' + errs[0].slice(0, 180) : '');
  await page.close();
}
policy = policies.strict; const page = await b.newPage(); await page.goto(`http://127.0.0.1:${srv.address().port}/native.html`);
console.log('platform', JSON.stringify(await page.evaluate(() => ({ dialog: 'showModal' in HTMLDialogElement.prototype, popover: 'showPopover' in HTMLElement.prototype, inert: 'inert' in HTMLElement.prototype, container: CSS.supports('container-type: inline-size'), anchor: CSS.supports('anchor-name: --a'), requestClose: 'requestClose' in HTMLDialogElement.prototype, idle: 'requestIdleCallback' in window }))));
// event.detail of a click by pointer and by key; focus return of a modal dialog; menu popover and Escape
await page.evaluate(() => { document.body.innerHTML = ''; const mk = (t, p) => { const n = Object.assign(document.createElement(t), p); document.body.append(n); return n; };
  window.log = []; const b1 = mk('button', { id: 'b1', textContent: 'one' }); b1.addEventListener('click', (e) => log.push(e.detail));
  const d = mk('dialog', { id: 'd' }); d.append(Object.assign(document.createElement('button'), { id: 'in', textContent: 'in' })); const b2 = mk('button', { id: 'b2', textContent: 'open' }); b2.addEventListener('click', () => d.showModal());
  const m = mk('div', { id: 'm', textContent: 'menu' }); m.setAttribute('popover', ''); m.append(Object.assign(document.createElement('button'), { id: 'mi', textContent: 'item' })); const b3 = mk('button', { id: 'b3', textContent: 'menu' }); b3.addEventListener('click', () => { m.showPopover(); document.querySelector('#mi').focus(); }); });
await page.click('#b1'); await page.focus('#b1'); await page.keyboard.press('Enter'); await page.keyboard.press('Space');
console.log('click detail: pointer, Enter, Space', await page.evaluate(() => log));
await page.focus('#b2'); await page.keyboard.press('Enter'); const inD = await page.evaluate(() => document.activeElement.id); for (let i = 0; i < 4; i++) await page.keyboard.press('Tab'); const trap = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName); await page.keyboard.press('Escape');
console.log('dialog: focus inside', inD, 'after 4 tabs', trap, 'after Escape', await page.evaluate(() => document.activeElement.id));
await page.focus('#b3'); await page.keyboard.press('Enter'); const inM = await page.evaluate(() => document.activeElement.id); await page.keyboard.press('Escape');
console.log('popover: focus inside', inM, 'after Escape', await page.evaluate(() => [document.activeElement.id, document.querySelector('#m').matches(':popover-open')]));
await b.close(); srv.close();
