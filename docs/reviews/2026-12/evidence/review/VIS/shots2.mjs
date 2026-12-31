import { open } from './browser.mjs';
const FT=.3048, ft=(x,y,z)=>[x*FT,y*FT,z*FT];
const V={x:92,y:39,width:1032,height:788};
const mk = async (ctx={},query='?empty')=>{ const o=await open({query,context:{deviceScaleFactor:2,viewport:{width:1360,height:860},...ctx}}); o.page.setDefaultTimeout(120000);
 o.shot=async(n,clip=V)=>{await o.page.waitForTimeout(300);await o.page.screenshot({path:`s/${n}.png`,timeout:120000,...(clip?{clip}:{})});}; return o;};
// raw access: hook so scene/renderer visible
const hook = p=>p.evaluate(()=>{ plumbline.THREE.Object3D.prototype.onBeforeRender=function(r,s,c){window.__r=r;if(s?.isScene)window.__s=s;window.__c=c;}; });
let o=await mk(); let {page,at,move,idle}=o;
await hook(page);
await o.shot('30-empty',null);
// geometry through ops: a box, a cylinder pushed, a tall slab, a lone face seen from below
await page.evaluate(async()=>{ const F=.3048,V3=plumbline.THREE.Vector3,v=(x,y,z)=>new V3(x*F,y*F,z*F),op=plumbline.ops,d=plumbline.doc.root;
 const newest=()=>d.q.faceIds();
 await op.rectangle([v(0,0,0),v(10,0,0),v(10,8,0),v(0,8,0)]); let f=newest().at(-1); await op.push(f,6*F);
 let b=new Set(newest()); await op.circle(v(17,4,0),3*F,new V3(0,0,1)); f=newest().find(i=>!b.has(i)); await op.push(f,7*F);
 b=new Set(newest()); await op.rectangle([v(24,0,0),v(30,0,0),v(30,6,0),v(24,6,0)]); 
 plumbline.setView('iso'); });
await idle();
console.log(await page.evaluate(()=>JSON.stringify([plumbline.stats(),plumbline.doc.root.q.faceIds().map(i=>{const f=plumbline.doc.root.q.face(i);return [i,f.flat,f.normal?.map(n=>+n.toFixed(2))]})])));
await o.shot('31-shapes');
const zoom=async(p,n,s=240)=>{const q=await at(p);await page.mouse.move(q.x,q.y);for(let i=0;i<Math.abs(n);i++){await page.mouse.wheel(0,n>0?-s:s);await page.waitForTimeout(50);}};
await zoom(ft(17,4,7),5); await o.shot('32-cyl-close');
await page.evaluate(()=>plumbline.setView('iso'));
// select tests with real clicks
await page.keyboard.press('Space');
await o.click(ft(3,0,4)); await o.shot('33-facesel');
await page.keyboard.press('Escape'); await o.click(ft(5,0,6)); await o.shot('34-edgesel');
await page.keyboard.press('Escape');
{const q=await at(ft(17,1,4)); await page.mouse.click(q.x,q.y,{clickCount:3});} await idle(); await o.shot('35-tripsel');
await page.keyboard.press('Escape');
await page.keyboard.press('p'); await move(ft(3,0,4)); await o.shot('36-pushhover');
{const q=await at(ft(3,0,4)); await page.mouse.move(q.x,q.y);await page.mouse.down(); await page.mouse.move(q.x-50,q.y+30,{steps:8}); await page.waitForTimeout(500); await o.shot('37-pushpreview',null); await page.mouse.up(); await idle(); await page.keyboard.press('Control+z'); await idle();}
// line inference
await page.keyboard.press('l'); await move(ft(5,0,6)); await o.shot('38-midpoint'); await page.mouse.down();await page.mouse.up(); await move(ft(5,0,9)); await o.shot('39-rubber'); 
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
// rectangle preview
await page.keyboard.press('r'); await move(ft(2,0,1)); await page.mouse.down();await page.mouse.up(); await move(ft(6,0,4)); await o.shot('40-rectpreview'); await page.keyboard.press('Escape');
// rotate protractor
await page.keyboard.press('Space'); await o.click(ft(27,3,0)); await page.keyboard.press('q'); await move(ft(27,3,0)); await page.waitForTimeout(100); await o.shot('41-rotate'); await page.keyboard.press('Escape'); await page.keyboard.press('Space');
// typed measurement + error status
await page.keyboard.press('l'); await page.keyboard.type("12'6"); await o.page.screenshot({path:'s/42-bottom.png',clip:{x:0,y:820,width:1360,height:40}});
await page.keyboard.press('Escape');
// underside
await page.evaluate(()=>plumbline.setView('iso')); 
await page.mouse.move(600,430);await page.mouse.down({button:'right'});await page.mouse.move(600,300,{steps:6});await page.mouse.up({button:'right'}); await o.shot('43-below');
// interior/back faces: delete a side of the box
await page.evaluate(async()=>{const q=plumbline.doc.root.q; const F=.3048; const id=q.faceIds().find(i=>{const f=q.face(i);return f.normal&&f.normal[1]<-.9;}); await plumbline.ops.erase([id]); await plumbline.ops.paint(q.faceIds().slice(1,2),'#4f7a8a'); plumbline.setView('iso');}); await idle(); await o.shot('44-backs');
console.log('err',o.errors); await o.close();

// narrow + dpr1 + dark OS
o=await mk({viewport:{width:900,height:700}},'?sample'); await o.shot('50-narrow900',null); await o.close();
o=await mk({viewport:{width:390,height:780},hasTouch:true,isMobile:true},'?sample'); await o.shot('51-phone',null); await o.close();
o=await mk({deviceScaleFactor:1},'?sample'); await o.shot('52-dpr1',null); await o.close();
// focus / disabled states, tab key
o=await mk({colorScheme:'dark'},'?sample'); for(let i=0;i<3;i++) await o.page.keyboard.press('Tab'); await o.page.screenshot({path:'s/53-focus.png',clip:{x:0,y:0,width:700,height:120}});
console.log(await o.page.evaluate(()=>{const e=document.activeElement;return e.tagName+' '+e.textContent.trim()+' '+getComputedStyle(e).outline;})); 
// type and size census, contrast
console.log(await o.page.evaluate(()=>{const m={};for(const e of document.querySelectorAll('#app *')){if(!e.childNodes.length||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const c=getComputedStyle(e);const k=c.fontSize+'/'+c.fontWeight;m[k]=(m[k]||0)+1;}return JSON.stringify(m)+' '+getComputedStyle(document.body).fontFamily;}));
await o.close();
// loading screen: stall app.js boot by blocking vendor
{const { serve }=await import('./browser.mjs'); const {server,base}=await serve(); const { createRequire }=await import('node:module'); const {chromium}=createRequire(process.env.PLUMBLINE + '/')('playwright'); const b=await chromium.launch(); const c=await b.newContext({viewport:{width:1360,height:860},colorScheme:'dark'}); const p=await c.newPage(); await p.route('**/vendor.js',()=>{}); await p.goto(base,{waitUntil:'commit'}); await p.waitForTimeout(1200); await p.screenshot({path:'s/54-loading.png'}); await b.close(); server.close();}
