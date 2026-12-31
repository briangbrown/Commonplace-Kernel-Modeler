import { createRequire } from 'node:module'; import { serve } from '../OPS/browser.mjs';
const {chromium}=createRequire(process.env.PLUMBLINE + '/')('playwright');
const {server,base}=await serve({root:process.env.PLUMBLINE});
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for (const [w,h] of [[1360,860],[1024,700]]) { const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage(); await p.goto(base+'?empty'); await p.evaluate(()=>plumbline.ready);
 console.log(w,h,JSON.stringify(await p.evaluate(async()=>{const F=.3048,V=(x,y)=>new plumbline.THREE.Vector3(x*F,y*F,0);await plumbline.K.draw.cuboid(plumbline.doc.root.model,{base:{kind:'rectangle',corners:[[0,0,0],[4*F,0,0],[4*F,4*F,0],[0,4*F,0]]},height:4*F});plumbline.syncView();plumbline.setView('iso');plumbline.zoomFit();const s=plumbline.screenOf([6*F,6*F,0]);const r=document.querySelector('#view').getBoundingClientRect();const e=document.elementFromPoint(r.left+s.x,r.top+s.y);return {s,view:[r.width,r.height],hit:e&&(e.id||e.tagName)}}))); await c.close(); }
await b.close(); server.close();
