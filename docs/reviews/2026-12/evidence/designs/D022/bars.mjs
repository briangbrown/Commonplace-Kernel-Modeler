import { open } from './browser.mjs';
for (const [w, h] of [[1360, 860], [1024, 700], [680, 430], [320, 256]]) {
  const { page, close } = await open({ query: '?sample', context: { viewport: { width: w, height: h } } });
  const r = await page.evaluate(() => {
    const top = document.querySelector('#top'), tools = document.querySelector('#tools'), hint = document.querySelector('#hint'), out = {};
    const v = document.querySelector('#view').getBoundingClientRect();
    out.view = [Math.round(v.width), Math.round(v.height)];
    out.topNeeds = top.scrollWidth; out.topHas = top.clientWidth;
    out.toolsNeeds = tools.scrollHeight; out.toolsHas = tools.clientHeight;
    const px = []; for (const id of ['push', 'select', 'move', 'follow']) { plumbline.setTool(id); const s = hint.textContent; hint.style.position = 'absolute'; const need = hint.scrollWidth; hint.style.position = ''; px.push([id, s.length, hint.scrollWidth, hint.clientWidth]); }
    out.hint = px;
    const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(hint).font; const s = 'Click a face, move, click again (or drag). It snaps level with other points and flush with parallel faces.'; out.pxPerChar = +(c.measureText(s).width / s.length).toFixed(2);
    return out;
  });
  console.log(w, h, JSON.stringify(r));
  await close();
}
