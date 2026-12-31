import { open } from './browser.mjs';
const { page, close, at, move, idle, errors } = await open({ query: '?sample' });
page.setDefaultTimeout(120000);
const ev=(f,a)=>page.evaluate(f,a);
const pts=await ev(()=>{const i=plumbline.doc.insts.find(i=>plumbline.defOf(i).name==='Floor'); plumbline.selection.insts.clear(); plumbline.selection.insts.add(i); plumbline.commands['g-edit'](); plumbline.setView('iso'); plumbline.setTool('push'); const b=plumbline.defOf(i).part.geo.box,o=[]; for(let a=0;a<5;a++)for(let c=0;c<5;c++)o.push([b.min.x+(b.max.x-b.min.x)*(a+.5)/5,b.min.y+(b.max.y-b.min.y)*(c+.5)/5,b.max.z]); return o});
for (const v of ['iso','top']) { await ev((v)=>plumbline.setView(v),v); let hit=0; for(const p of pts){const s=await at(p); await page.mouse.click(s.x,s.y); if(await ev(()=>{const r=!!plumbline.tools.push.s; plumbline.tools.push.cancel(); return r})) hit++;} console.log(v,hit,'of',pts.length,await ev(()=>document.querySelector('#status').textContent)); }
await ev(()=>plumbline.setView('iso')); await page.screenshot({path:'faded.png'});
console.log(errors); await close();
