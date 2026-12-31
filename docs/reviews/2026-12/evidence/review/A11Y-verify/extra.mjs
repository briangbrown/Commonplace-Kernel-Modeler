import { open, devices } from './browser.mjs';
const out=(k,v)=>console.log(k+': '+JSON.stringify(v));
{ const { defaultBrowserType, ...c } = devices['iPhone 14']; const s=await open({query:'?empty',context:c}); const {page}=s; page.setDefaultTimeout(60000);
 for (const [touch,a,b] of [[1,[.35,.6],[.65,.5]],[1,[.2,.5],[.8,.62]],[1,[.3,.7],[.7,.72]],[0,[.35,.6],[.65,.5]],[0,[.2,.5],[.8,.62]]]) {
  await page.evaluate(()=>{plumbline.commands.new();return plumbline.idle()}); await page.evaluate(()=>{plumbline.setView('iso');plumbline.setTool('rect')});
  const v=await page.evaluate(()=>{const r=document.querySelector('#view').getBoundingClientRect();return [r.left,r.top,r.width,r.height]});
  const P=q=>[v[0]+v[2]*q[0],v[1]+v[3]*q[1]];
  if(touch){await page.touchscreen.tap(...P(a));await page.waitForTimeout(600);await page.touchscreen.tap(...P(b));}
  else {await page.mouse.click(...P(a));await page.waitForTimeout(600);await page.mouse.move(...P(b),{steps:4});await page.mouse.click(...P(b));}
  await page.evaluate(()=>plumbline.idle());
  out('rect '+(touch?'touch':'mouse')+JSON.stringify([a,b]),await page.evaluate(()=>{const t=plumbline.tools.rect,l=plumbline.infer.last;return {faces:plumbline.stats().counts.faceCount,p0:!!t.p0,a:t.a,b:t.b,snap:l&&[l.type,l.label],shown:document.querySelector('#snaplabel').textContent}}));
 }
 await s.close(); }
{ const s=await open({query:'?sample'}); const {page}=s; page.setDefaultTimeout(60000);
 // modifier auto-repeat
 await page.evaluate(()=>plumbline.setTool('move')); const v=await page.evaluate(()=>{const r=document.querySelector('#view').getBoundingClientRect();return [r.left,r.top,r.width,r.height]});
 await page.mouse.click(v[0]+v[2]*.5,v[1]+v[3]*.5);
 const cp=()=>page.evaluate(()=>plumbline.tools.move.s?.copy); const seq=[await cp()];
 await page.keyboard.down('Control');seq.push(await cp()); for(let i=0;i<3;i++){await page.keyboard.down('Control');seq.push(await cp());} await page.keyboard.up('Control'); out('copy flag while Ctrl auto-repeats',seq);
 await page.keyboard.press('Escape');
 // ctx loss
 const r=await page.evaluate(async()=>{const c=document.querySelector('canvas'),gl=c.getContext('webgl2'),e=gl.getExtension('WEBGL_lose_context');const px=()=>{const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const d=x.getImageData(0,0,t.width,t.height).data;let n=new Set();for(let i=0;i<d.length;i+=4*97)n.add(d[i]<<16|d[i+1]<<8|d[i+2]);return n.size};const o={before:px()};e.loseContext();await new Promise(r=>setTimeout(r,1500));o.lost=px();o.status=document.querySelector('#status').textContent;e.restoreContext();await new Promise(r=>setTimeout(r,3000));o.restoredNoInput=px();plumbline.setView('iso');await new Promise(r=>setTimeout(r,3000));o.afterRender=px();return o});
 out('context loss, distinct colors',r); out('errors',s.errors); await page.screenshot({path:'shots/ctx.png'}); await s.close(); }
